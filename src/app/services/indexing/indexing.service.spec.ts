import { IFileMetadata } from '../../common/metadata/i-file-metadata';
import { MusicFileMetadata } from '../../common/metadata/music-file-metadata';
import { IMock, It, Mock, Times } from 'typemoq';
import { Logger } from '../../common/logger';
import { NotificationServiceBase } from '../notification/notification.service.base';
import { FolderServiceBase } from '../folder/folder.service.base';
import { SettingsBase } from '../../common/settings/settings.base';
import { IndexingService } from './indexing.service';
import { Observable, Subject } from 'rxjs';
import { DesktopBase } from '../../common/io/desktop.base';
import { AlbumArtworkIndexer } from './album-artwork-indexer';
import { IpcProxyBase } from '../../common/io/ipc-proxy.base';
import { IIndexingMessage } from './messages/i-indexing-message';
import { TrackRepositoryBase } from '../../data/repositories/track-repository.base';
import { AlbumArtworkRepositoryBase } from '../../data/repositories/album-artwork-repository.base';
import { PlaybackService } from '../playback/playback.service';
import { TrackFiller } from './track-filler';
import { SchedulerBase } from '../../common/scheduling/scheduler.base';
import { ArtistArtworkIndexer } from './artist-artwork-indexer';
import { Track } from '../../data/entities/track';
import { ArtistArtworkRepositoryBase } from '../../data/repositories/artist-artwork-repository.base';
import { AlbumArtworkChange, OnlineAlbumArtworkIndexer } from './online-album-artwork-indexer';

describe('IndexingService', () => {
    let notificationServiceMock: IMock<NotificationServiceBase>;
    let folderServiceMock: IMock<FolderServiceBase>;
    let playbackServiceMock: IMock<PlaybackService>;
    let albumArtworkIndexerMock: IMock<AlbumArtworkIndexer>;
    let artistArtworkIndexerMock: IMock<ArtistArtworkIndexer>;
    let trackFillerMock: IMock<TrackFiller>;
    let desktopMock: IMock<DesktopBase>;
    let schedulerMock: IMock<SchedulerBase>;
    let settingsMock: IMock<SettingsBase>;
    let ipcProxyMock: IMock<IpcProxyBase>;
    let loggerMock: IMock<Logger>;
    let trackRepositoryMock: IMock<TrackRepositoryBase>;
    let albumArtworkRepositoryMock: IMock<AlbumArtworkRepositoryBase>;
    let artistArtworkRepositoryMock: IMock<ArtistArtworkRepositoryBase>;
    let onlineAlbumArtworkIndexerMock: IMock<OnlineAlbumArtworkIndexer>;

    let folderService_foldersChanged: Subject<void>;

    let onIndexingWorkerMessage: Subject<IIndexingMessage>;
    let onIndexingWorkerExit: Subject<void>;

    beforeEach(() => {
        notificationServiceMock = Mock.ofType<NotificationServiceBase>();
        folderServiceMock = Mock.ofType<FolderServiceBase>();
        playbackServiceMock = Mock.ofType<PlaybackService>();
        trackFillerMock = Mock.ofType<TrackFiller>();
        desktopMock = Mock.ofType<DesktopBase>();
        schedulerMock = Mock.ofType<SchedulerBase>();
        albumArtworkIndexerMock = Mock.ofType<AlbumArtworkIndexer>();
        artistArtworkIndexerMock = Mock.ofType<ArtistArtworkIndexer>();
        settingsMock = Mock.ofType<SettingsBase>();
        ipcProxyMock = Mock.ofType<IpcProxyBase>();
        loggerMock = Mock.ofType<Logger>();
        trackRepositoryMock = Mock.ofType<TrackRepositoryBase>();
        albumArtworkRepositoryMock = Mock.ofType<AlbumArtworkRepositoryBase>();
        artistArtworkRepositoryMock = Mock.ofType<ArtistArtworkRepositoryBase>();
        onlineAlbumArtworkIndexerMock = Mock.ofType<OnlineAlbumArtworkIndexer>();
        onlineAlbumArtworkIndexerMock.setup((x) => x.artworkChanged$).returns(() => new Subject<AlbumArtworkChange>().asObservable());

        folderService_foldersChanged = new Subject();
        const folderService_foldersChanged$: Observable<void> = folderService_foldersChanged.asObservable();
        folderServiceMock.setup((x) => x.foldersChanged$).returns(() => folderService_foldersChanged$);

        onIndexingWorkerMessage = new Subject();
        const onIndexingWorkerMessage$: Observable<IIndexingMessage> = onIndexingWorkerMessage.asObservable();
        ipcProxyMock.setup((x) => x.onIndexingWorkerMessage$).returns(() => onIndexingWorkerMessage$);

        onIndexingWorkerExit = new Subject();
        const onIndexingWorkerExit$: Observable<void> = onIndexingWorkerExit.asObservable();
        ipcProxyMock.setup((x) => x.onIndexingWorkerExit$).returns(() => onIndexingWorkerExit$);
    });

    function createSut(): IndexingService {
        return new IndexingService(
            notificationServiceMock.object,
            folderServiceMock.object,
            playbackServiceMock.object,
            albumArtworkIndexerMock.object,
            artistArtworkIndexerMock.object,
            albumArtworkRepositoryMock.object,
            artistArtworkRepositoryMock.object,
            trackRepositoryMock.object,
            trackFillerMock.object,
            desktopMock.object,
            schedulerMock.object,
            settingsMock.object,
            ipcProxyMock.object,
            loggerMock.object,
            onlineAlbumArtworkIndexerMock.object,
        );
    }

    describe('constructor', () => {
        it('should create', () => {
            // Arrange, Act
            const sut: IndexingService = createSut();

            // Assert
            expect(sut).toBeDefined();
        });
    });

    it('cancels online artwork immediately when a folder changes', () => {
        createSut();
        folderService_foldersChanged.next();
        onlineAlbumArtworkIndexerMock.verify((x) => x.cancel(), Times.once());
    });

    it('cancels online artwork before waiting for the manual refresh notification', async () => {
        let showNotification!: () => void;
        notificationServiceMock
            .setup((x) => x.refreshingAsync())
            .returns(() => new Promise<void>((resolve) => (showNotification = resolve)));
        const sut = createSut();
        const refresh = sut.indexCollectionAlwaysAsync();
        onlineAlbumArtworkIndexerMock.verify((x) => x.cancel(), Times.once());
        ipcProxyMock.verify((x) => x.sendToMainProcess('indexing-worker', It.isAny()), Times.never());
        showNotification();
        await refresh;
        ipcProxyMock.verify((x) => x.sendToMainProcess('indexing-worker', It.isAny()), Times.once());
    });

    it('does not cancel the current artwork pass when a concurrent refresh is ignored', async () => {
        const sut = createSut();
        sut.isIndexingCollection = true;
        await sut.indexCollectionAlwaysAsync();
        onlineAlbumArtworkIndexerMock.verify((x) => x.cancel(), Times.never());
        ipcProxyMock.verify((x) => x.sendToMainProcess('indexing-worker', It.isAny()), Times.never());
    });

    it('starts online artwork only after offline indexing and the finished event', async () => {
        let finishOffline!: () => void;
        const offline = new Promise<void>((resolve) => (finishOffline = resolve));
        let finishArtist!: () => void;
        const artist = new Promise<void>((resolve) => (finishArtist = resolve));
        albumArtworkIndexerMock.setup((x) => x.indexAlbumArtworkAsync()).returns(() => offline);
        artistArtworkIndexerMock.setup((x) => x.indexArtistArtworkAsync()).returns(() => artist);
        settingsMock.setup((x) => x.downloadMissingAlbumCovers).returns(() => true);
        const order: string[] = [];
        onlineAlbumArtworkIndexerMock.setup((x) => x.start(It.isAny())).callback(() => order.push('online'));
        const sut = createSut();
        sut.indexingFinished$.subscribe(() => order.push('finished'));

        await sut.indexCollectionAlwaysAsync();
        onIndexingWorkerExit.next();
        await Promise.resolve();
        expect(order).toEqual([]);
        finishOffline();
        await Promise.resolve();
        expect(order).toEqual([]);
        finishArtist();
        await Promise.resolve();
        await Promise.resolve();

        expect(order).toEqual(['finished', 'online']);
        expect(sut.isIndexingCollection).toBe(false);
    });

    it('starts online artwork after refreshing album grouping', async () => {
        settingsMock.setup((x) => x.downloadMissingAlbumCovers).returns(() => true);
        const sut = createSut();
        sut.onAlbumGroupingChanged();

        await sut.indexCollectionIfOptionsHaveChangedAsync();

        onlineAlbumArtworkIndexerMock.verify((x) => x.start(It.isAny()), Times.once());
    });

    describe('indexAfterTagChangeAsync', () => {
        it.each([
            // grouping, changed field, cover changed, should refresh
            ['', 'none', false, false],
            ['', 'none', true, true],
            ['', 'albumKey', false, true],
            ['', 'albumKey2', false, false],
            ['2', 'albumKey2', false, true],
            ['3', 'albumKey', false, false],
        ])('refreshes artwork only when needed (grouping "%s", changed %s, cover changed %s)', async (grouping, field, hasChanged, refresh) => {
            // Arrange
            const track: Track = Object.assign(new Track('path'), {
                albumKey: 'a',
                albumKey2: 'b',
                albumKey3: 'c',
                needsAlbumArtworkIndexing: 0,
            });
            const fileMetadata: IFileMetadata = new MusicFileMetadata('path');
            settingsMock.setup((x) => x.albumKeyIndex).returns(() => grouping);
            trackRepositoryMock.setup((x) => x.getTracksForPaths(['path'])).returns(() => [track]);
            trackFillerMock
                .setup((x) => x.addGivenFileMetadataToTrackAsync(track, fileMetadata, false))
                .returns(() => Promise.resolve(Object.assign(track, { [field]: 'changed', needsAlbumArtworkIndexing: 1 })));
            const sut: IndexingService = createSut();

            // Act
            await sut.indexAfterTagChangeAsync([fileMetadata], hasChanged);

            // Assert
            expect(track.needsAlbumArtworkIndexing).toEqual(refresh ? 1 : 0);
            albumArtworkIndexerMock.verify((x) => x.indexAlbumArtworkAsync(), refresh ? Times.once() : Times.never());
        });
    });

    describe('indexArtistArtworkOnlyAsync', () => {
        it('should refresh missing artists artwork', async () => {
            // Arrange
            const sut: IndexingService = createSut();

            // Act
            await sut.indexArtistArtworkOnlyAsync(true);

            // Assert
            artistArtworkIndexerMock.verify((x) => x.refreshMissingArtistsArtworkAsync(), Times.once());
        });

        it('should refresh all artists artwork including manually set images', async () => {
            // Arrange
            const sut: IndexingService = createSut();

            // Act
            await sut.indexArtistArtworkOnlyAsync(false);

            // Assert
            artistArtworkRepositoryMock.verify((x) => x.clearManuallySetFlag(), Times.never());
            artistArtworkIndexerMock.verify((x) => x.refreshAllArtistsArtworkAsync(), Times.once());
        });

        it('should refresh all artists artwork except manually set images', async () => {
            // Arrange
            const sut: IndexingService = createSut();

            // Act
            await sut.indexArtistArtworkOnlyAsync(false, true);

            // Assert
            artistArtworkRepositoryMock.verify((x) => x.clearManuallySetFlag(), Times.once());
            artistArtworkIndexerMock.verify((x) => x.refreshAllArtistsArtworkAsync(), Times.once());
        });
    });

    describe('reindexReplayGainForExistingTracks', () => {
        it('should return early when indexing is already running', () => {
            // Arrange
            const sut: IndexingService = createSut();
            sut.isIndexingCollection = true;

            // Act
            sut.reindexReplayGainForExistingTracks();

            // Assert
            ipcProxyMock.verify((x) => x.sendToMainProcess('indexing-worker', It.isAny()), Times.never());
        });

        it('should route ReplayGain reindexing through the indexing worker', () => {
            // Arrange
            const sut: IndexingService = createSut();
            settingsMock.setup((x) => x.skipRemovedFilesDuringRefresh).returns(() => true);
            desktopMock.setup((x) => x.getApplicationDataDirectory()).returns(() => '/appData');

            // Act
            sut.reindexReplayGainForExistingTracks();

            // Assert
            ipcProxyMock.verify(
                (x) =>
                    x.sendToMainProcess('indexing-worker', {
                        task: 'replaygain',
                        skipRemovedFilesDuringRefresh: true,
                        applicationDataDirectory: '/appData',
                    }),
                Times.once(),
            );
        });

        it('should refresh playback queue when replaygain indexing worker exits', async () => {
            // Arrange
            const sut: IndexingService = createSut();
            const track1: Track = new Track('Path 1');
            const track2: Track = new Track('Path 2');
            const tracks: Track[] = [track1, track2];

            settingsMock.setup((x) => x.skipRemovedFilesDuringRefresh).returns(() => true);
            desktopMock.setup((x) => x.getApplicationDataDirectory()).returns(() => '/appData');
            trackRepositoryMock.setup((x) => x.getVisibleTracks()).returns(() => tracks);

            // Act
            sut.reindexReplayGainForExistingTracks();
            onIndexingWorkerExit.next();
            await Promise.resolve();

            // Assert
            playbackServiceMock.verify((x) => x.updateQueueTracks(tracks), Times.once());
            albumArtworkIndexerMock.verify((x) => x.indexAlbumArtworkAsync(), Times.never());
            expect(sut.isIndexingCollection).toBeFalsy();
        });
    });
});
