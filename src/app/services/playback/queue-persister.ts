import { Injectable } from '@angular/core';
import { QueuedTrackRepositoryBase } from '../../data/repositories/queued-track-repository.base';
import { Queue } from './queue';
import { Logger } from '../../common/logger';
import { QueuedTrack } from '../../data/entities/queued-track';
import { TrackModel } from '../track/track-model';
import { QueueRestoreInfo } from './queue-restore-info';
import { TrackModelFactory } from '../track/track-model-factory';
import { SettingsBase } from '../../common/settings/settings.base';
import { Track } from '../../data/entities/track';
import { TrackRepositoryBase } from '../../data/repositories/track-repository.base';
import { Timer } from '../../common/scheduling/timer';
import { FileAccessBase } from '../../common/io/file-access.base';

@Injectable({ providedIn: 'root' })
export class QueuePersister {
    public constructor(
        private queuedTrackRepository: QueuedTrackRepositoryBase,
        private trackRepository: TrackRepositoryBase,
        private trackModelFactory: TrackModelFactory,
        private settings: SettingsBase,
        private fileAccess: FileAccessBase,
        private logger: Logger,
    ) {}

    public save(queue: Queue, playingTrack: TrackModel | undefined, progressSeconds: number): void {
        this.logger.info(`Saving queue`, 'QueuePersister', 'save');

        const queuedTracks: QueuedTrack[] = [];

        try {
            for (const track of queue.tracks) {
                const queuedTrack: QueuedTrack = new QueuedTrack(track.path);
                queuedTrack.isPlaying = 0;
                queuedTrack.progressSeconds = 0;
                queuedTrack.orderId = queue.getPlaybackOrderIndex(track);

                if (playingTrack && track.path === playingTrack.path) {
                    queuedTrack.isPlaying = 1;
                    queuedTrack.progressSeconds = progressSeconds;
                }

                queuedTracks.push(queuedTrack);
            }

            this.queuedTrackRepository.saveQueuedTracks(queuedTracks);

            this.logger.info(`Saved queue of ${queuedTracks.length} tracks`, 'QueuePersister', 'save');
        } catch (e: unknown) {
            if (e instanceof Error) {
                this.logger.error(e, 'Failed to save queue', 'QueuePersister', 'save');
            }
        }

        return;
    }

    public async restoreAsync(): Promise<QueueRestoreInfo> {
        this.logger.info(`Restoring queue`, 'QueuePersister', 'restore');

        try {
            const savedQueuedTracks: QueuedTrack[] | undefined = this.queuedTrackRepository.getSavedQueuedTracks();

            if (!savedQueuedTracks || savedQueuedTracks.length === 0) {
                this.logger.info(`No saved queued tracks found`, 'QueuePersister', 'restore');
                return new QueueRestoreInfo([], [], undefined, 0);
            }

            const timer = new Timer();
            timer.start();

            const tracks: Track[] = this.trackRepository.getTracksForPaths(savedQueuedTracks.map((x) => x.path)) ?? [];
            const collectionTracks: Map<string, Track> = new Map(tracks.map((track) => [track.path, track]));
            const albumKeyIndex = this.settings.albumKeyIndex;

            const tracksModels: TrackModel[] = [];
            let playingTrack: TrackModel | undefined = undefined;
            let progressSeconds: number = 0;

            for (const savedTrack of [...savedQueuedTracks].sort((a, b) => a.orderId - b.orderId)) {
                const trackModel: TrackModel | undefined = await this.createTrackModelAsync(
                    savedTrack.path,
                    collectionTracks.get(savedTrack.path),
                    albumKeyIndex,
                );

                if (trackModel == undefined) {
                    continue;
                }

                tracksModels.push(trackModel);

                if (savedTrack.isPlaying === 1 && playingTrack == undefined) {
                    playingTrack = trackModel;
                    progressSeconds = savedTrack.progressSeconds;
                }
            }

            timer.stop();

            this.logger.info(
                `Restored queue of ${tracksModels.length} tracks. Time required: ${timer.elapsedMilliseconds} ms`,
                'QueuePersister',
                'restore',
            );

            // The tracks are restored in playback order
            const playbackOrder: number[] = tracksModels.map((_, index) => index);

            return new QueueRestoreInfo(tracksModels, playbackOrder, playingTrack, progressSeconds);
        } catch (e: unknown) {
            if (e instanceof Error) {
                this.logger.error(e, 'Failed to restore queue', 'QueuePersister', 'restore');
            }
        }

        return new QueueRestoreInfo([], [], undefined, 0);
    }

    private async createTrackModelAsync(
        path: string,
        collectionTrack: Track | undefined,
        albumKeyIndex: string,
    ): Promise<TrackModel | undefined> {
        if (collectionTrack != undefined) {
            // A copy, because the same track can be queued more than once
            return this.trackModelFactory.createFromTrack({ ...collectionTrack } as Track, albumKeyIndex);
        }

        // Files which are not in the collection are read from disk, unless they no longer exist
        if (!this.fileAccess.pathExists(path)) {
            return undefined;
        }

        return await this.trackModelFactory.createFromFileAsync(path, albumKeyIndex);
    }
}
