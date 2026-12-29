import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { Logger } from '../../common/logger';
import { RadioPlayer, RadioPlayerStatus } from '../playback/audio-player/radio-player';
import { PlaylistResolver } from './playlist-resolver';
import { IcyMetadataReader } from './icy-metadata-reader';
import { RadioStation } from '../../data/entities/radio-station';

@Injectable({ providedIn: 'root' })
export class RadioPlaybackService {
    private readonly _status: BehaviorSubject<RadioPlayerStatus> = new BehaviorSubject<RadioPlayerStatus>('stopped');
    private _currentStation: RadioStation | undefined;
    private _requestId: number = 0;

    public constructor(
        private radioPlayer: RadioPlayer,
        private playlistResolver: PlaylistResolver,
        private icyMetadataReader: IcyMetadataReader,
        private logger: Logger,
    ) {
        this.radioPlayer.status$.subscribe((status) => this._status.next(status));
        this.status$.subscribe((status) => this.readTitles(status));
        this.icyMetadataReader.title$.subscribe((title) => {
            if (title !== '') {
                this.logger.info(`Now playing '${title}'`, 'RadioPlaybackService', 'constructor');
            }
        });
    }

    public readonly status$: Observable<RadioPlayerStatus> = this._status.asObservable();

    public get title$(): Observable<string> {
        return this.icyMetadataReader.title$;
    }

    public get status(): RadioPlayerStatus {
        return this._status.value;
    }

    public get currentStation(): RadioStation | undefined {
        return this._currentStation;
    }

    public get analyser(): AnalyserNode {
        return this.radioPlayer.analyser;
    }

    public async playAsync(station: RadioStation): Promise<void> {
        this.radioPlayer.stop();
        const requestId: number = ++this._requestId;
        this._currentStation = station;
        this._status.next('connecting');

        let streamUrls: string[];

        try {
            streamUrls = await this.playlistResolver.resolveStreamUrlsAsync(station.sourceUrl);
        } catch (e: unknown) {
            if (requestId === this._requestId) {
                this.logger.error(e, `Could not get the streams of '${station.sourceUrl}'`, 'RadioPlaybackService', 'playAsync');
                this._status.next('failed');
            }

            return;
        }

        if (requestId === this._requestId) {
            await this.radioPlayer.playAsync(streamUrls);
        }
    }

    public stop(): void {
        this._requestId++;
        this.radioPlayer.stop();
    }

    public setVolume(linearVolume: number): void {
        this.radioPlayer.setVolume(linearVolume);
    }

    public async setAudioOutputDeviceAsync(deviceId: string): Promise<void> {
        await this.radioPlayer.setAudioOutputDeviceAsync(deviceId);
    }

    private readTitles(status: RadioPlayerStatus): void {
        if (status === 'playing') {
            this.icyMetadataReader.start(this.radioPlayer.streamUrl);
        } else {
            this.icyMetadataReader.stop();
        }
    }
}
