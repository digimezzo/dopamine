import { Injectable } from '@angular/core';
import { PlaybackInformation } from '../playback-information/playback-information';
import { MediaSessionProxy } from '../../common/io/media-session-proxy';
import { TrackModel } from '../track/track-model';
import { Observable, Subject } from 'rxjs';
import { PlaybackInformationFactory } from '../playback-information/playback-information.factory';
import { FileAccessBase } from '../../common/io/file-access.base';
import { Logger } from '../../common/logger';

@Injectable({ providedIn: 'root' })
export class MediaSessionService {
    private playEvent = new Subject<void>();
    private pauseEvent = new Subject<void>();
    private previousTrackEvent = new Subject<void>();
    private nextTrackEvent = new Subject<void>();
    private metadataVersion = 0;
    private artworkUrl: string | undefined;

    public constructor(
        private playbackInformationFactory: PlaybackInformationFactory,
        private mediaSessionProxy: MediaSessionProxy,
        private fileAccess: FileAccessBase,
        private logger: Logger,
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

    public async setMetadataAsync(track: TrackModel): Promise<void> {
        const version = ++this.metadataVersion;
        const playbackInformation: PlaybackInformation = await this.playbackInformationFactory.createAsync(track);
        if (version !== this.metadataVersion) {
            return;
        }
        let artworkUrl: string | undefined;

        try {
            const imageUrl = playbackInformation.imageUrl;
            let image: Buffer;
            let type: string;

            if (imageUrl.startsWith('file:///')) {
                image = await this.fileAccess.getFileContentAsBufferAsync(imageUrl.substring('file:///'.length));
                type = 'image/jpeg';
            } else {
                const match = /^data:([^;,]+);base64,/.exec(imageUrl);
                if (!match) {
                    throw new Error('Unsupported media session artwork URL');
                }
                image = Buffer.from(imageUrl.substring(match[0].length), 'base64');
                type = match[1];
            }

            if (version !== this.metadataVersion) {
                return;
            }

            artworkUrl = URL.createObjectURL(new Blob([Uint8Array.from(image)], { type }));
        } catch (error: unknown) {
            this.logger.error(error, `Could not create media session artwork for track '${track.path}'`, 'MediaSessionService', 'setMetadataAsync');
        }

        if (version !== this.metadataVersion) {
            return;
        }

        this.mediaSessionProxy.setMetadata(
            playbackInformation.track?.title ?? '',
            playbackInformation.track?.artists ?? '',
            playbackInformation.track?.albumTitle ?? '',
            artworkUrl,
        );
        if (this.artworkUrl !== undefined) {
            URL.revokeObjectURL(this.artworkUrl);
        }
        this.artworkUrl = artworkUrl;
    }

    public clearMetadata(): void {
        this.metadataVersion++;
        this.mediaSessionProxy.setPlaybackState('none');
        this.mediaSessionProxy.setPositionState();
        this.mediaSessionProxy.clearMetadata();
        if (this.artworkUrl !== undefined) {
            URL.revokeObjectURL(this.artworkUrl);
            this.artworkUrl = undefined;
        }
    }

    public updatePlaybackState(duration: number, position: number, playbackRate: number, isPlaying: boolean): void {
        this.mediaSessionProxy.setPlaybackState(isPlaying ? 'playing' : 'paused');

        if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(position) ||
            !Number.isFinite(playbackRate) || playbackRate <= 0) {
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
