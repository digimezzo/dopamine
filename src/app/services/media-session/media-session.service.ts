import { Injectable } from '@angular/core';
import { Constants } from '../../common/application/constants';
import { PlaybackInformation } from '../playback-information/playback-information';
import { MediaSessionProxy } from '../../common/io/media-session-proxy';
import { TrackModel } from '../track/track-model';
import { Observable, Subject } from 'rxjs';
import { PlaybackInformationFactory } from '../playback-information/playback-information.factory';

@Injectable({ providedIn: 'root' })
export class MediaSessionService {
    private playEvent = new Subject<void>();
    private pauseEvent = new Subject<void>();
    private previousTrackEvent = new Subject<void>();
    private nextTrackEvent = new Subject<void>();
    private currentTrack: TrackModel | undefined;

    public constructor(
        private playbackInformationFactory: PlaybackInformationFactory,
        private mediaSessionProxy: MediaSessionProxy,
    ) {}

    public playEvent$: Observable<void> = this.playEvent.asObservable();
    public pauseEvent$: Observable<void> = this.pauseEvent.asObservable();
    public previousTrackEvent$: Observable<void> = this.previousTrackEvent.asObservable();
    public nextTrackEvent$: Observable<void> = this.nextTrackEvent.asObservable();

    public initialize(): void {
        this.mediaSessionProxy.setActionHandler('play', () => this.playEvent.next());
        this.mediaSessionProxy.setActionHandler('pause', () => this.pauseEvent.next());
        this.mediaSessionProxy.setActionHandler('previoustrack', () => this.previousTrackEvent.next());
        this.mediaSessionProxy.setActionHandler('nexttrack', () => this.nextTrackEvent.next());
    }

    // Makes sure that media keys also work when no track is loaded
    public keepAlive(): void {
        void this.mediaSessionProxy.keepAliveAsync();
    }

    public async setMetadataAsync(track: TrackModel): Promise<void> {
        this.currentTrack = track;
        const playbackInformation: PlaybackInformation = await this.playbackInformationFactory.createAsync(track);

        if (track !== this.currentTrack) {
            // Another track started, or playback stopped, while the information was loading.
            return;
        }

        this.mediaSessionProxy.setMetadata(
            playbackInformation.track?.title ?? '',
            playbackInformation.track?.artists ?? '',
            playbackInformation.track?.albumTitle ?? '',
            playbackInformation.imageUrl,
        );
    }

    // A station has no track, duration or position
    public showStation(name: string, isPlaying: boolean): void {
        // So that information which is still loading for a track does not replace the station
        this.currentTrack = undefined;
        this.mediaSessionProxy.setMetadata(name, '', '', Constants.emptyImage);
        this.mediaSessionProxy.setPositionState();
        this.mediaSessionProxy.setPlaybackState(isPlaying ? 'playing' : 'paused');
    }

    public clearMetadata(): void {
        this.currentTrack = undefined;
        this.mediaSessionProxy.setPlaybackState('none');
        this.mediaSessionProxy.setPositionState();
        this.mediaSessionProxy.clearMetadata();
    }

    public updatePlaybackState(duration: number, position: number, playbackRate: number, isPlaying: boolean): void {
        this.mediaSessionProxy.setPlaybackState(isPlaying ? 'playing' : 'paused');

        if (
            !Number.isFinite(duration) ||
            duration <= 0 ||
            !Number.isFinite(position) ||
            !Number.isFinite(playbackRate) ||
            playbackRate <= 0
        ) {
            this.mediaSessionProxy.setPositionState();
            return;
        }

        this.mediaSessionProxy.setPositionState({
            duration,
            position: Math.min(duration, Math.max(0, position)),
            playbackRate,
        });
    }
}
