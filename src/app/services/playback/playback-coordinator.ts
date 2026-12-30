import { Injectable } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { AudioOutputDeviceService } from '../audio-output-device/audio-output-device.service';
import { MediaSessionService } from '../media-session/media-session.service';
import { RadioPlaybackService } from '../radio/radio-playback.service';
import { RadioTitle } from '../radio/radio-title';
import { RadioStation } from '../../data/entities/radio-station';
import { RadioPlayerStatus } from './audio-player/radio-player';
import { TrackModel } from '../track/track-model';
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
        private mediaSessionService: MediaSessionService,
        audioOutputDeviceService: AudioOutputDeviceService,
    ) {
        // Media keys and the media controls of the system
        this.mediaSessionService.playEvent$.subscribe(() => void this.togglePlaybackAsync());
        this.mediaSessionService.pauseEvent$.subscribe(() => void this.togglePlaybackAsync());
        this.mediaSessionService.previousTrackEvent$.subscribe(() => void this.playPreviousAsync());
        this.mediaSessionService.nextTrackEvent$.subscribe(() => void this.playNextAsync());
        this.radioPlaybackService.status$.subscribe((status) => this.showStationInMediaSession(status));

        this.radioPlaybackService.setVolume(this.playbackService.volume);
        this.playbackService.volumeChanged$.subscribe((volume) => this.radioPlaybackService.setVolume(volume));
        this.playbackService.playbackStarted$.subscribe(() => this.switchToTracks());
        this.playbackService.playbackResumed$.subscribe(() => this.switchToTracks());
        audioOutputDeviceService.usedDeviceRemoved$.subscribe(() => this.radioPlaybackService.stop());
    }

    public get radioStatus$(): Observable<RadioPlayerStatus> {
        return this.radioPlaybackService.status$;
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

    // The song which the active station says it is playing
    public get radioTitle(): RadioTitle | undefined {
        return this._activeSource === 'radio' ? this.radioPlaybackService.currentTitle : undefined;
    }

    public get radioTitleChanged$(): Observable<void> {
        return this.radioPlaybackService.titleChanged$;
    }

    // Lyrics and artist information need an artist, which not every station title has
    public get hasArtistPages(): boolean {
        return this._activeSource === 'tracks' || (this.radioTitle?.artist ?? '') !== '';
    }

    public get recentRadioTitles(): RadioTitle[] {
        return this.radioPlaybackService.recentTitles;
    }

    public get radioFailureMessage(): string {
        return navigator.onLine ? 'could-not-play-station' : 'no-internet-connection';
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

    // Radio has no previous or next. Without this check, they would unexpectedly start a track.
    public async playPreviousAsync(): Promise<void> {
        if (this._activeSource === 'tracks') {
            await this.playbackService.playPreviousAsync();
        }
    }

    public async playNextAsync(): Promise<void> {
        if (this._activeSource === 'tracks') {
            await this.playbackService.playNextAsync();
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
            this.showTrackInMediaSession();
            this.activeSourceChanged.next('tracks');
        }
    }

    private showStationInMediaSession(status: RadioPlayerStatus): void {
        const station: RadioStation | undefined = this.radioStation;

        if (station == undefined) {
            return;
        }

        const isPlaying: boolean = status === 'connecting' || status === 'playing';
        this.mediaSessionService.showStation(station.name, isPlaying);

        // Without any audio, the system stops sending media keys
        if (!isPlaying) {
            this.mediaSessionService.keepAlive();
        }
    }

    private showTrackInMediaSession(): void {
        const track: TrackModel | undefined = this.playbackService.currentTrack;

        if (track == undefined) {
            this.mediaSessionService.clearMetadata();
            return;
        }

        void this.mediaSessionService.setMetadataAsync(track);
        this.mediaSessionService.updatePlaybackState(
            this.playbackService.progress.totalSeconds,
            this.playbackService.progress.progressSeconds,
            this.playbackService.playbackSpeed,
            this.playbackService.canPause,
        );
    }
}
