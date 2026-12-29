import { Injectable } from '@angular/core';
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

    public get activeSource(): PlaybackSource {
        return this._activeSource;
    }

    public get currentStation(): RadioStation | undefined {
        return this.radioPlaybackService.currentStation;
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
        this._activeSource = 'radio';

        // Pausing, not stopping, keeps the position in the track.
        if (this.playbackService.canPause) {
            this.playbackService.pause();
        }

        await this.radioPlaybackService.playAsync(station);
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
        }
    }
}
