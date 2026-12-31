import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { Logger } from '../../../common/logger';
import { MathExtensions } from '../../../common/math-extensions';
import { SettingsBase } from '../../../common/settings/settings.base';
import { EqualizerServiceBase } from '../../equalizer/equalizer.service.base';
import { AudioOutput } from './audio-output';

export type RadioPlayerStatus = 'connecting' | 'playing' | 'stopped' | 'failed';

const CONNECT_TIMEOUT_MILLISECONDS = 10000;
const MAXIMUM_RECONNECTS = 3;
// A stream which played this long was healthy, so losing it doesn't count towards the maximum.
const STABLE_STREAM_MILLISECONDS = 60000;
const STALL_CHECK_MILLISECONDS = 5000;
// This many checks without progress and the stream is considered lost
const MAXIMUM_STALLED_CHECKS = 3;

@Injectable({ providedIn: 'root' })
export class RadioPlayer {
    private readonly _audio: HTMLAudioElement = new Audio();
    private readonly _audioOutput: AudioOutput;
    private readonly _status: BehaviorSubject<RadioPlayerStatus> = new BehaviorSubject<RadioPlayerStatus>('stopped');
    private _requestId: number = 0;
    private _streamUrl: string = '';
    private _reconnects: number = 0;
    private _stallCheck: ReturnType<typeof setInterval> | undefined;

    public constructor(
        private mathExtensions: MathExtensions,
        equalizerService: EqualizerServiceBase,
        settings: SettingsBase,
        private logger: Logger,
    ) {
        this._audioOutput = new AudioOutput(equalizerService, settings, logger);
        this._audioOutput.connect(this._audio);
    }

    public readonly status$: Observable<RadioPlayerStatus> = this._status.asObservable();

    // The stream which is playing, or was playing last
    public get streamUrl(): string {
        return this._streamUrl;
    }

    public get analyser(): AnalyserNode {
        return this._audioOutput.analyser;
    }

    /**
     * Plays the first stream URL which works. A newer call, or stop(), cancels this one.
     */
    public async playAsync(streamUrls: string[]): Promise<void> {
        const requestId: number = ++this._requestId;
        this._reconnects = 0;
        this.release();

        await this.connectAsync(streamUrls, 0, requestId);
    }

    public stop(): void {
        this._requestId++;
        this.release();
        this._status.next('stopped');
    }

    public setVolume(linearVolume: number): void {
        // log(0) is undefined. So we provide a minimum of 0.01.
        const volume: number = linearVolume > 0 ? this.mathExtensions.linearToLogarithmic(linearVolume, 0.01, 1) : 0;
        this._audio.volume = Math.min(1, volume);
    }

    public async setAudioOutputDeviceAsync(deviceId: string): Promise<void> {
        await this._audioOutput.setAudioOutputDeviceAsync(deviceId);
    }

    private async connectAsync(streamUrls: string[], startIndex: number, requestId: number): Promise<void> {
        this._status.next('connecting');

        for (let attempt: number = 0; attempt < streamUrls.length; attempt++) {
            const index: number = (startIndex + attempt) % streamUrls.length;

            try {
                await this.startStreamAsync(streamUrls[index]);
            } catch (e: unknown) {
                if (requestId !== this._requestId) {
                    return;
                }

                this.logger.error(e, `Could not play stream '${streamUrls[index]}'`, 'RadioPlayer', 'connectAsync');
                this.release();
                continue;
            }

            if (requestId !== this._requestId) {
                return;
            }

            // A live stream is not supposed to end. When it does, the connection was lost.
            const playingSince: number = Date.now();
            const reconnect = (): void => {
                if (Date.now() - playingSince >= STABLE_STREAM_MILLISECONDS) {
                    this._reconnects = 0;
                }

                this.reconnect(streamUrls, index, requestId);
            };
            this._audio.onended = reconnect;
            this._audio.onerror = reconnect;
            this.watchForStall(reconnect);
            this._status.next('playing');
            return;
        }

        if (requestId === this._requestId) {
            this._status.next('failed');
        }
    }

    private reconnect(streamUrls: string[], index: number, requestId: number): void {
        if (requestId !== this._requestId) {
            return;
        }

        this.release();

        if (++this._reconnects > MAXIMUM_RECONNECTS) {
            this._status.next('failed');
            return;
        }

        void this.connectAsync(streamUrls, index, requestId);
    }

    // A stream can stop sending without ending or failing
    private watchForStall(onStalled: () => void): void {
        let lastTime: number = this._audio.currentTime;
        let stalledChecks: number = 0;

        this._stallCheck = setInterval(() => {
            stalledChecks = this._audio.currentTime === lastTime ? stalledChecks + 1 : 0;
            lastTime = this._audio.currentTime;

            if (stalledChecks >= MAXIMUM_STALLED_CHECKS) {
                onStalled();
            }
        }, STALL_CHECK_MILLISECONDS);
    }

    private async startStreamAsync(streamUrl: string): Promise<void> {
        let timeoutId: ReturnType<typeof setTimeout> | undefined;
        const timeout: Promise<never> = new Promise((_, reject) => {
            timeoutId = setTimeout(() => reject(new Error('Connecting timed out')), CONNECT_TIMEOUT_MILLISECONDS);
        });

        this._audio.src = streamUrl;
        this._streamUrl = streamUrl;

        try {
            await Promise.race([this._audio.play(), timeout]);
        } finally {
            clearTimeout(timeoutId);
        }
    }

    // Removing the source closes the connection. Only pausing would keep downloading the stream.
    private release(): void {
        clearInterval(this._stallCheck);
        this._audio.onended = null;
        this._audio.onerror = null;
        this._audio.pause();
        this._audio.removeAttribute('src');
        this._audio.load();
    }
}
