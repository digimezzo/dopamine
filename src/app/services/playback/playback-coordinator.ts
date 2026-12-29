import { Injectable } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { AudioOutputDeviceService } from '../audio-output-device/audio-output-device.service';
import { RadioPlaybackService } from '../radio/radio-playback.service';
import { RadioStation } from '../../data/entities/radio-station';
import { RadioPlayerStatus } from './audio-player/radio-player';
import { PlaybackService } from './playback.service';

export type PlaybackSource = 'tracks' | 'radio';

/**
 * Makes sure that either tracks or radio play, and knows which of the two is active.
 */
@Injectable({ providedIn: 'root' })
export class PlaybackCoordinator {
    private _activeSource: PlaybackSource = 'tracks';
    private readonly activeSourceChanged: Subject<PlaybackSource> = new Subject();

    public constructor(
        private playbackService: PlaybackService,
        private radioPlaybackService: RadioPlaybackService,
        audioOutputDeviceService: AudioOutputDeviceService,
    ) {
        this.radioPlaybackService.setVolume(this.playbackService.volume);
        this.playbackService.volumeChanged$.subscribe((volume) => this.radioPlaybackService.setVolume(volume));
        this.playbackService.playbackStarted$.subscribe(() => this.switchToTracks());
        this.playbackService.playbackResumed$.subscribe(() => this.switchToTracks());
        audioOutputDeviceService.usedDeviceRemoved$.subscribe(() => this.radioPlaybackService.stop());
    }

    public readonly activeSourceChanged$: Observable<PlaybackSource> = this.activeSourceChanged.asObservable();

    public get activeSource(): PlaybackSource {
        return this._activeSource;
    }

    public get currentStation(): RadioStation | undefined {
        return this.radioPlaybackService.currentStation;
    }

    // The station which the playback controls are about, if radio is active
    public get radioStation(): RadioStation | undefined {
        return this._activeSource === 'radio' ? this.currentStation : undefined;
    }

    public get isRadioBusy(): boolean {
        const status: RadioPlayerStatus = this.radioPlaybackService.status;

        return this._activeSource === 'radio' && (status === 'connecting' || status === 'playing');
    }

    public get radioStatus(): RadioPlayerStatus {
        return this.radioPlaybackService.status;
    }

    public get analyser(): AnalyserNode {
        return this._activeSource === 'radio' ? this.radioPlaybackService.analyser : this.playbackService.audioPlayer.analyser;
    }

    public get isPaused(): boolean {
        return this._activeSource === 'radio' ? this.radioPlaybackService.status !== 'playing' : this.playbackService.audioPlayer.isPaused;
    }

    public async playStationAsync(station: RadioStation): Promise<void> {
        const sourceBefore: PlaybackSource = this._activeSource;
        this._activeSource = 'radio';

        // Pausing, not stopping, keeps the position in the track.
        if (this.playbackService.canPause) {
            this.playbackService.pause();
        }

        const playing: Promise<void> = this.radioPlaybackService.playAsync(station);

        // After starting, so that the station is already known to whoever listens
        if (sourceBefore !== 'radio') {
            this.activeSourceChanged.next('radio');
        }

        await playing;
    }

    // Play/pause, for whichever source is active. A live stream cannot be paused, so radio stops.
    public async togglePlaybackAsync(): Promise<void> {
        if (this._activeSource === 'tracks') {
            await this.playbackService.togglePlaybackAsync();
        } else if (this.isRadioBusy) {
            this.stopStation();
        } else if (this.currentStation != undefined) {
            await this.playStationAsync(this.currentStation);
        }
    }

    // For a station which is removed: the controls go back to the tracks
    public closeStation(station: RadioStation): void {
        if (this._activeSource === 'radio' && this.currentStation?.sourceUrl === station.sourceUrl) {
            this.switchToTracks();
        }
    }

    public stopStation(): void {
        this.radioPlaybackService.stop();
    }

    public async setAudioOutputDeviceAsync(deviceId: string): Promise<void> {
        await this.playbackService.audioPlayer.setAudioOutputDeviceAsync(deviceId);
        await this.radioPlaybackService.setAudioOutputDeviceAsync(deviceId);
    }

    private switchToTracks(): void {
        if (this._activeSource === 'radio') {
            this._activeSource = 'tracks';
            this.radioPlaybackService.stop();
            this.activeSourceChanged.next('tracks');
        }
    }
}
