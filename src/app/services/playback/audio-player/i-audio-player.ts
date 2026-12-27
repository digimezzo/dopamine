import { Observable } from 'rxjs';
import { TrackModel } from '../../track/track-model';

export interface IAudioPlayer {
    playbackFinished$: Observable<void>;
    playbackFailed$: Observable<string>;
    playingPreloadedTrack$: Observable<TrackModel>;
    progressSeconds: number;
    totalSeconds: number;
    analyser: AnalyserNode;
    isPaused: boolean;
    playAsync(track: TrackModel): Promise<void>;
    startPausedAsync(track: TrackModel, skipSeconds: number): Promise<void>;
    stop(): void;
    pause(): void;
    resumeAsync(): Promise<void>;
    setVolume(volume: number, replayGainMultiplier?: number): void;
    setPlaybackRate(rate: number): void;
    readonly canPreservePitch: boolean;
    /** When true, the pitch doesn't change with the playback speed. */
    setPreservesPitch(preservesPitch: boolean): void;
    skipToSecondsAsync(seconds: number): Promise<void>;
    /** Pass undefined to forget the preloaded track. */
    preloadNext(track: TrackModel | undefined): void;
    getAudio(): HTMLAudioElement | undefined;
    setAudioOutputDeviceAsync(deviceId: string): Promise<void>;
}
