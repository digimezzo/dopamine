import { Observable, Subject } from 'rxjs';
import { Logger } from '../../../common/logger';
import { MathExtensions } from '../../../common/math-extensions';
import { IAudioPlayer } from './i-audio-player';
import { TrackModel } from '../../track/track-model';
import { PathUtils } from '../../../common/utils/path-utils';
import { DecodedAudioSource } from '../decoded-audio-source';
import { MidiSynthesisProgress } from '../midi/midi-synthesis-progress';
import { AudioEqualizer } from './audio-equalizer';
import { EqualizerServiceBase } from '../../equalizer/equalizer.service.base';
import { SettingsBase } from '../../../common/settings/settings.base';

export class LegacyAudioPlayer implements IAudioPlayer {
    private _audio: HTMLAudioElement;
    private _nextAudio: HTMLAudioElement;
    private _playbackFinished: Subject<void> = new Subject();
    private _playbackFailed: Subject<string> = new Subject();
    private _playingPreloadedTrack: Subject<TrackModel> = new Subject();
    private _audioContext: AudioContext;
    private _analyser: AnalyserNode;
    private _equalizer: AudioEqualizer;
    private _isPaused: boolean = false;
    private shouldPauseAfterStarting: boolean = false;
    private skipSecondsAfterStarting: number = 0;
    private _playRequestId: number = 0;
    private _audioPlayRequestId: number = 0;
    private _isLoading: boolean = false;

    public constructor(
        private mathExtensions: MathExtensions,
        private equalizerService: EqualizerServiceBase,
        private logger: Logger,
        private settings: SettingsBase,
    ) {
        this._audio = new Audio();
        this._nextAudio = new Audio();
        this._audioContext = new AudioContext();

        this._analyser = this._audioContext.createAnalyser();
        this._analyser.fftSize = 128;

        this._equalizer = new AudioEqualizer(this._audioContext);
        this._equalizer.output.connect(this._analyser);
        this._analyser.connect(this._audioContext.destination);
        this.equalizerService.register(this._equalizer);

        // An audio element which was connected to an AudioContext is never garbage collected, not even after disconnecting it.
        // So, all tracks are played with the same 2 elements.
        for (const audio of [this._audio, this._nextAudio]) {
            this._audioContext.createMediaElementSource(audio).connect(this._equalizer.input);
        }

        try {
            // This fails during unit tests because setSinkId() does not exist on HTMLAudioElement
            // eslint-disable-next-line @typescript-eslint/ban-ts-comment
            // @ts-ignore
            // eslint-disable-next-line @typescript-eslint/no-unsafe-call
            this._audio.setSinkId('default');
        } catch (e: unknown) {
            // Suppress this error, but log it, in case it happens in production.
            this.logger.error(e, 'Could not perform setSinkId()', 'AudioPlayer', 'constructor');
        }

        this._audio.defaultPlaybackRate = 1;
        this._audio.playbackRate = 1;
        this._audio.volume = 1;
        this._audio.muted = false;

        this.setAudioOutputDeviceAsync(this.settings.preferredAudioOutputDeviceId);
    }

    public async setAudioOutputDeviceAsync(deviceId: string): Promise<void> {
        try {
            // setSinkId() on AudioContext is not yet part of the TS lib.dom typings.
            // eslint-disable-next-line @typescript-eslint/no-unsafe-call, @typescript-eslint/no-explicit-any
            await (this._audioContext as any).setSinkId(deviceId || 'default');
        } catch (e: unknown) {
            this.logger.error(e, `Could not set audio output device '${deviceId}'`, 'LegacyAudioPlayer', 'setAudioOutputDeviceAsync');
        }
    }

    public playbackFinished$: Observable<void> = this._playbackFinished.asObservable();
    public playbackFailed$: Observable<string> = this._playbackFailed.asObservable();
    public playingPreloadedTrack$: Observable<TrackModel> = this._playingPreloadedTrack.asObservable();

    public get analyser(): AnalyserNode {
        return this._analyser;
    }

    public get isPaused(): boolean {
        return this._isPaused;
    }

    public get progressSeconds(): number {
        if (isNaN(this._audio.currentTime)) {
            return 0;
        }

        return this._audio.currentTime;
    }

    public get totalSeconds(): number {
        if (isNaN(this._audio.duration)) {
            return 0;
        }

        return this._audio.duration;
    }

    public async playAsync(track: TrackModel): Promise<void> {
        this.shouldPauseAfterStarting = false;
        this.skipSecondsAfterStarting = 0;
        await this.loadAndPlayAsync(track);
    }

    private async loadAndPlayAsync(track: TrackModel): Promise<void> {
        let playableAudioFilePath: string = PathUtils.createPlayableAudioFilePath(track.path);
        const playRequestId: number = ++this._playRequestId;
        MidiSynthesisProgress.waitFor(playableAudioFilePath);
        this._isPaused = false;
        this._isLoading = false;

        if (DecodedAudioSource.mayNeedDecoding(playableAudioFilePath)) {
            this._isLoading = true;
            this._audio.onended = () => {
                // Intentionally left blank
            };
            this._audio.pause();

            playableAudioFilePath = await DecodedAudioSource.resolveAsync(playableAudioFilePath);

            if (playRequestId !== this._playRequestId) {
                // A newer track was requested, or playback was stopped, while this one was decoding.
                return;
            }

            this._isLoading = false;
        }

        // This is a workaround to fix flickering of OS media controls when switching track from the media controls
        const audio: HTMLAudioElement = this._nextAudio;
        audio.volume = this._audio.volume;
        audio.src = playableAudioFilePath;
        audio.muted = this._audio.muted;
        audio.defaultPlaybackRate = this._audio.defaultPlaybackRate;
        audio.playbackRate = this._audio.playbackRate;

        this._audio.onended = () => {
            // Intentionally left blank
        };

        this.releaseAudio(this._audio);
        this._nextAudio = this._audio;
        this._audio = audio;
        this._audioPlayRequestId = playRequestId;

        try {
            if (this._isPaused) {
                // pause() was called while the track was decoding.
                this._audio.onended = () => this._playbackFinished.next();

                if (this.shouldPauseAfterStarting) {
                    await this.skipToSecondsAsync(this.skipSecondsAfterStarting);
                    this.shouldPauseAfterStarting = false;
                    this.skipSecondsAfterStarting = 0;
                }

                return;
            }

            await audio.play();

            if (playRequestId !== this._audioPlayRequestId) {
                // A newer track was requested while this one was starting.
                return;
            }

            this._audio.onended = () => this._playbackFinished.next();

            if (this.shouldPauseAfterStarting) {
                this.pause();
            }

            if (this.shouldPauseAfterStarting || this.skipSecondsAfterStarting > 0) {
                await this.skipToSecondsAsync(this.skipSecondsAfterStarting);
                this.shouldPauseAfterStarting = false;
                this.skipSecondsAfterStarting = 0;
            }
        } catch (e: unknown) {
            if (playRequestId !== this._audioPlayRequestId) {
                // play() was aborted because a newer track was requested while this one was starting.
                return;
            }

            if (this._isPaused && e instanceof DOMException && e.name === 'AbortError') {
                // play() was aborted because pause() was called while the track was starting.
                this._audio.onended = () => this._playbackFinished.next();

                if (this.shouldPauseAfterStarting) {
                    await this.skipToSecondsAsync(this.skipSecondsAfterStarting);
                    this.shouldPauseAfterStarting = false;
                    this.skipSecondsAfterStarting = 0;
                }

                return;
            }

            this.logger.error(e, `Audio src failed to load: ${this._audio.src}`, 'LegacyAudioPlayer', 'play');
            this.shouldPauseAfterStarting = false;
            this.skipSecondsAfterStarting = 0;

            this._playbackFailed.next(this._audio.src);
        }
    }

    public async startPausedAsync(track: TrackModel, skipSeconds: number): Promise<void> {
        this.shouldPauseAfterStarting = true;
        this.skipSecondsAfterStarting = skipSeconds;

        // Synthesizing MIDI takes seconds. Waiting for it would keep the application on the loading screen.
        if (/\.midi?$/i.test(track.path)) {
            void this.loadAndPlayAsync(track);
            return;
        }

        await this.loadAndPlayAsync(track);
    }

    public stop(): void {
        MidiSynthesisProgress.waitFor(undefined);
        this._playRequestId++;
        this._isLoading = false;
        this._audio.currentTime = 0;
        this._audio.pause();
    }

    public pause(): void {
        this._isPaused = true;
        this._audio.pause();
    }

    public async resumeAsync(): Promise<void> {
        if (this._isLoading) {
            // The track will start playing once decoding completes.
            this.shouldPauseAfterStarting = false;
            this._isPaused = false;
            return;
        }

        await this._audio.play();
        this._isPaused = false;
    }

    public setVolume(linearVolume: number, replayGainMultiplier: number = 1): void {
        // log(0) is undefined. So we provide a minimum of 0.01.
        const logarithmicVolume: number = linearVolume > 0 ? this.mathExtensions.linearToLogarithmic(linearVolume, 0.01, 1) : 0;
        // HTMLAudioElement.volume must be in [0, 1].
        this._audio.volume = Math.min(1, logarithmicVolume * replayGainMultiplier);
    }

    public setPlaybackRate(rate: number): void {
        this._audio.defaultPlaybackRate = rate;
        this._audio.playbackRate = rate;
    }

    public readonly canPreservePitch: boolean = true;

    public setPreservesPitch(preservesPitch: boolean): void {
        // The two elements swap roles on every track change, so both need it.
        this._audio.preservesPitch = preservesPitch;
        this._nextAudio.preservesPitch = preservesPitch;
    }

    // eslint-disable-next-line @typescript-eslint/require-await
    public async skipToSecondsAsync(seconds: number): Promise<void> {
        if (this._isLoading) {
            this.skipSecondsAfterStarting = seconds;
            return;
        }

        this._audio.currentTime = seconds;
    }

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    public preloadNext(track: TrackModel | undefined): void {
        // Not implemented as not supported by legacy audio player.
    }

    public getAudio(): HTMLAudioElement | undefined {
        return this._audio;
    }

    private releaseAudio(audio: HTMLAudioElement): void {
        // Free the decoder and media resources held by an element until it's used for another track.
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
    }
}
