import { Injectable, OnDestroy } from '@angular/core';
import { Observable, Subject, Subscription } from 'rxjs';
import { Logger } from '../../common/logger';
import { FolderServiceBase } from '../folder/folder.service.base';
import { SettingsBase } from '../../common/settings/settings.base';
import { PromiseUtils } from '../../common/utils/promise-utils';
import { NotificationServiceBase } from '../notification/notification.service.base';
import { DesktopBase } from '../../common/io/desktop.base';
import { IIndexingMessage } from './messages/i-indexing-message';
import { AddingTracksMessage } from './messages/adding-tracks-message';
import { AlbumArtworkIndexer } from './album-artwork-indexer';
import { IpcProxyBase } from '../../common/io/ipc-proxy.base';
import { TrackRepositoryBase } from '../../data/repositories/track-repository.base';
import { AlbumArtworkRepositoryBase } from '../../data/repositories/album-artwork-repository.base';
import { IFileMetadata } from '../../common/metadata/i-file-metadata';
import { Track } from '../../data/entities/track';
import { TrackFiller } from './track-filler';
import { PlaybackService } from '../playback/playback.service';
import { SchedulerBase } from '../../common/scheduling/scheduler.base';
import { ArtistArtworkIndexer } from './artist-artwork-indexer';
import { ArtistArtworkRepositoryBase } from '../../data/repositories/artist-artwork-repository.base';
import { AlbumArtworkChange, OnlineAlbumArtworkIndexer } from './online-album-artwork-indexer';

@Injectable()
export class IndexingService implements OnDestroy {
    private indexingFinished: Subject<void> = new Subject();
    private subscription: Subscription = new Subscription();
    private foldersHaveChanged: boolean = false;
    private albumGroupingHasChanged: boolean = false;
    private currentIndexingTask: string = '';

    public constructor(
        private notificationService: NotificationServiceBase,
        private folderService: FolderServiceBase,
        private playbackService: PlaybackService,
        private albumArtworkIndexer: AlbumArtworkIndexer,
        private artistArtworkIndexer: ArtistArtworkIndexer,
        private albumArtworkRepository: AlbumArtworkRepositoryBase,
        private artistArtworkRepository: ArtistArtworkRepositoryBase,
        private trackRepository: TrackRepositoryBase,
        private trackFiller: TrackFiller,
        private desktop: DesktopBase,
        private scheduler: SchedulerBase,
        private settings: SettingsBase,
        private ipcProxy: IpcProxyBase,
        private logger: Logger,
        private onlineAlbumArtworkIndexer: OnlineAlbumArtworkIndexer,
    ) {
        this.initializeSubscriptions();
    }

    public indexingFinished$: Observable<void> = this.indexingFinished.asObservable();
    public albumArtworkChanged$: Observable<AlbumArtworkChange> = this.onlineAlbumArtworkIndexer.artworkChanged$;

    public isIndexingCollection: boolean = false;

    public ngOnDestroy(): void {
        this.onlineAlbumArtworkIndexer.cancel();
        this.subscription.unsubscribe();
    }

    public initializeSubscriptions(): void {
        this.subscription.add(
            this.folderService.foldersChanged$.subscribe(() => {
                this.onlineAlbumArtworkIndexer.cancel();
                this.foldersHaveChanged = true;
            }),
        );

        this.ipcProxy.onIndexingWorkerMessage$.subscribe((message: IIndexingMessage) => {
            PromiseUtils.noAwait(this.showNotification(message));
        });

        this.ipcProxy.onIndexingWorkerExit$.subscribe(() => {
            void this.handleOnIndexingWorkerExitAsync();
        });
    }

    private async handleOnIndexingWorkerExitAsync(): Promise<void> {
        if (this.currentIndexingTask === 'replaygain') {
            const tracks: Track[] = this.trackRepository.getVisibleTracks() ?? [];
            this.playbackService.updateQueueTracks(tracks);
        } else {
            await this.albumArtworkIndexer.indexAlbumArtworkAsync();
            await this.artistArtworkIndexer.indexArtistArtworkAsync();
        }

        this.isIndexingCollection = false;
        this.currentIndexingTask = '';
        this.finishIndexing(true);
    }

    public async indexCollectionIfOutdatedAsync(): Promise<void> {
        if (this.settings.showRefreshNotificationAtStartup) {
            await this.notificationService.refreshingAsync();
            await this.scheduler.sleepAsync(1000); // Wait a bit to ensure user sees a refreshing notification
        }
        this.indexCollection('outdated');
    }

    public async indexCollectionAlwaysAsync(): Promise<void> {
        if (!this.isIndexingCollection) {
            this.onlineAlbumArtworkIndexer.cancel();
        }
        await this.notificationService.refreshingAsync();
        await this.scheduler.sleepAsync(1000); // Wait a bit to ensure user sees a refreshing notification
        this.indexCollection('always');
    }

    public reindexReplayGainForExistingTracks(): void {
        if (this.isIndexingCollection) {
            this.logger.info('Already indexing.', 'IndexingService', 'reindexReplayGainForExistingTracks');

            return;
        }

        this.indexCollection('replaygain');
    }

    public async indexCollectionIfOptionsHaveChangedAsync(): Promise<void> {
        if (this.foldersHaveChanged) {
            this.logger.info('Folders have changed. Indexing collection.', 'IndexingService', 'indexCollectionIfOptionsHaveChanged');

            await this.notificationService.refreshingAsync();
            await this.scheduler.sleepAsync(1000); // Wait a bit to ensure user sees a refreshing notification
            this.indexCollection('always');
        } else if (this.albumGroupingHasChanged) {
            this.logger.info(
                'Album grouping has changed. Indexing album artwork.',
                'IndexingService',
                'indexCollectionIfOptionsHaveChanged',
            );
            await this.indexAlbumArtworkOnlyAsync(false);
        }
    }

    public async indexAfterTagChangeAsync(fileMetaDatas: IFileMetadata[], albumArtworkHasChanged: boolean): Promise<void> {
        const tracks: Track[] | undefined = this.trackRepository.getTracksForPaths(fileMetaDatas.map((f) => f.path));

        if (!tracks) {
            return;
        }

        const updatedTracks: Track[] = [];
        let shouldIndexAlbumArtwork: boolean = false;

        // Update track metadata in the database
        for (const track of tracks) {
            const fileMetaData: IFileMetadata | undefined = fileMetaDatas.find((f) => f.path === track.path);

            if (!fileMetaData) {
                continue;
            }

            // The filler overwrites these, so remember them first
            const previousAlbumKey: string | undefined = this.getAlbumKey(track);
            const previousFlag: number | undefined = track.needsAlbumArtworkIndexing;

            const updatedTrack: Track = await this.trackFiller.addGivenFileMetadataToTrackAsync(track, fileMetaData, false);

            const artworkIsOutdated: boolean = albumArtworkHasChanged || this.getAlbumKey(updatedTrack) !== previousAlbumKey;
            updatedTrack.needsAlbumArtworkIndexing = artworkIsOutdated ? 1 : previousFlag;
            shouldIndexAlbumArtwork ||= artworkIsOutdated;

            this.trackRepository.updateTrack(updatedTrack);
            updatedTracks.push(updatedTrack);
        }

        if (shouldIndexAlbumArtwork) {
            this.onlineAlbumArtworkIndexer.cancel();
            await this.runAlbumArtworkIndexingAsync();
        }

        // Refresh UI
        this.playbackService.updateQueueTracks(updatedTracks);
        this.finishIndexing(true);
    }

    private getAlbumKey(track: Track): string | undefined {
        switch (this.settings.albumKeyIndex) {
            case '2':
                return track.albumKey2;
            case '3':
                return track.albumKey3;
            default:
                return track.albumKey;
        }
    }

    public async indexAlbumArtworkOnlyAsync(onlyWhenHasNoCover: boolean, overwriteManuallyEditedCovers: boolean = false): Promise<void> {
        await this.runAlbumArtworkIndexingAsync(() => {
            const albumKeyIndex = this.settings.albumKeyIndex;

            if (overwriteManuallyEditedCovers) {
                this.albumArtworkRepository.clearManuallySetFlag();
            }

            this.trackRepository.enableNeedsAlbumArtworkIndexingForAllTracks(onlyWhenHasNoCover, albumKeyIndex);
        });
    }

    private async runAlbumArtworkIndexingAsync(flagTracks?: () => void): Promise<void> {
        if (this.isIndexingCollection) {
            this.logger.info('Already indexing.', 'IndexingService', 'runAlbumArtworkIndexingAsync');

            return;
        }

        this.isIndexingCollection = true;
        this.foldersHaveChanged = false;

        this.logger.info('Indexing collection.', 'IndexingService', 'runAlbumArtworkIndexingAsync');

        flagTracks?.();
        this.albumArtworkRepository.deleteAlbumArtworkWithoutCover();

        await this.albumArtworkIndexer.indexAlbumArtworkAsync();

        this.isIndexingCollection = false;
        this.finishIndexing(true);
    }

    public async indexArtistArtworkOnlyAsync(
        onlyWhenHasNoArtwork: boolean,
        overwriteManuallyEditedArtistImages: boolean = false,
    ): Promise<void> {
        if (this.isIndexingCollection) {
            this.logger.info('Already indexing.', 'IndexingService', 'indexArtistArtworkOnlyAsync');
            return;
        }

        this.isIndexingCollection = true;
        this.onlineAlbumArtworkIndexer.cancel();

        if (onlyWhenHasNoArtwork) {
            await this.artistArtworkIndexer.refreshMissingArtistsArtworkAsync();
        } else {
            if (overwriteManuallyEditedArtistImages) {
                this.artistArtworkRepository.clearManuallySetFlag();
            }
            await this.artistArtworkIndexer.refreshAllArtistsArtworkAsync();
        }

        this.isIndexingCollection = false;
        this.finishIndexing(false);
    }

    public onAlbumGroupingChanged(): void {
        this.onlineAlbumArtworkIndexer.cancel();
        this.albumGroupingHasChanged = true;
    }

    private finishIndexing(startOnline: boolean): void {
        const generation = this.onlineAlbumArtworkIndexer.currentGeneration;
        this.indexingFinished.next();
        if (startOnline && !this.isIndexingCollection && this.settings.downloadMissingAlbumCovers) {
            this.onlineAlbumArtworkIndexer.start(generation);
        }
    }

    private createWorkerArgs(task: string) {
        return {
            task: task,
            skipRemovedFilesDuringRefresh: this.settings.skipRemovedFilesDuringRefresh,
            applicationDataDirectory: this.desktop.getApplicationDataDirectory(),
        };
    }

    private async showNotification(message: IIndexingMessage): Promise<void> {
        switch (message.type) {
            case 'refreshing': {
                await this.notificationService.refreshingAsync();
                break;
            }
            case 'addingTracks': {
                const addingTracksMessage: AddingTracksMessage = <AddingTracksMessage>message;
                await this.notificationService.addedTracksAsync(
                    addingTracksMessage.numberOfAddedTracks,
                    addingTracksMessage.percentageOfAddedTracks,
                );
                break;
            }
            case 'removingTracks': {
                await this.notificationService.removingTracksAsync();
                break;
            }
            case 'updatingTracks': {
                await this.notificationService.updatingTracksAsync();
                break;
            }
            case 'updatingAlbumArtwork': {
                await this.notificationService.updatingAlbumArtworkAsync();
                break;
            }
            case 'dismiss': {
                this.notificationService.dismiss();
                break;
            }
            default: {
                break;
            }
        }
    }

    private indexCollection(task: string): void {
        if (this.isIndexingCollection) {
            this.logger.info('Already indexing.', 'IndexingService', 'indexCollection');
            return;
        }

        this.isIndexingCollection = true;
        this.onlineAlbumArtworkIndexer.cancel();
        this.currentIndexingTask = task;
        this.foldersHaveChanged = false;

        this.logger.info('Indexing collection.', 'IndexingService', 'indexCollection');

        this.ipcProxy.sendToMainProcess('indexing-worker', this.createWorkerArgs(task));
    }
}
