import { CdkVirtualScrollViewport } from '@angular/cdk/scrolling';
import { DialogServiceBase } from '../../../services/dialog/dialog.service.base';
import { FileServiceBase } from '../../../services/file/file.service.base';
import { MatDrawer } from '@angular/material/sidenav';
import { PlaybackQueueDockService } from '../../../services/playback-queue-dock/playback-queue-dock.service';
import { Observable, Subject } from 'rxjs';
import { IMock, It, Mock, Times } from 'typemoq';
import { PlaybackQueueComponent } from './playback-queue.component';
import { PlaybackService } from '../../../services/playback/playback.service';
import { ContextMenuOpener } from '../context-menu-opener';
import { SelectionWatcher } from '../selection-watcher';
import { PlaybackIndicationServiceBase } from '../../../services/playback-indication/playback-indication.service.base';
import { NavigationServiceBase } from '../../../services/navigation/navigation.service.base';
import { DateTime } from '../../../common/date-time';
import { TranslatorServiceBase } from '../../../services/translator/translator.service.base';
import { TrackModels } from '../../../services/track/track-models';
import { PlaybackStarted } from '../../../services/playback/playback-started';
import { TrackModel } from '../../../services/track/track-model';
import { Track } from '../../../data/entities/track';
import { SettingsMock } from '../../../testing/settings-mock';
import { SearchServiceBase } from '../../../services/search/search.service.base';
import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { AddToPlaylistMenu } from '../add-to-playlist-menu';

describe('PlaybackQueueComponent', () => {
    let playbackServiceMock: IMock<PlaybackService>;
    let addToPlaylistMenuMock: IMock<AddToPlaylistMenu>;
    let contextMenuOpenerMock: IMock<ContextMenuOpener>;
    let selectionWatcherMock: IMock<SelectionWatcher<TrackModel>>;
    let playbackIndicationServiceMock: IMock<PlaybackIndicationServiceBase>;
    let navigationServiceMock: IMock<NavigationServiceBase>;
    let searchServiceMock: IMock<SearchServiceBase>;
    let dateTimeMock: IMock<DateTime>;
    let translatorServiceMock: IMock<TranslatorServiceBase>;
    let playbackQueue: TrackModels;
    let playbackServicePlaybackStarted: Subject<PlaybackStarted>;
    let navigationServiceShowPlaybackQueueRequested: Subject<void>;
    let refreshPlaybackQueueListRequested: Subject<void>;
    let settingsMock: any;
    let dockServiceMock: IMock<PlaybackQueueDockService>;
    let drawerMock: IMock<MatDrawer>;
    let routerStub: any;
    let fileServiceMock: IMock<FileServiceBase>;
    let dialogServiceMock: IMock<DialogServiceBase>;

    function createComponent(): PlaybackQueueComponent {
        return new PlaybackQueueComponent(
            playbackServiceMock.object,
            addToPlaylistMenuMock.object,
            contextMenuOpenerMock.object,
            selectionWatcherMock.object,
            playbackIndicationServiceMock.object,
            navigationServiceMock.object,
            searchServiceMock.object,
            settingsMock,
            dockServiceMock.object,
            routerStub,
            fileServiceMock.object,
            dialogServiceMock.object,
            drawerMock.object,
        );
    }

    beforeEach(() => {
        playbackServiceMock = Mock.ofType<PlaybackService>();
        addToPlaylistMenuMock = Mock.ofType<AddToPlaylistMenu>();
        contextMenuOpenerMock = Mock.ofType<ContextMenuOpener>();
        selectionWatcherMock = Mock.ofType<SelectionWatcher<TrackModel>>();
        playbackIndicationServiceMock = Mock.ofType<PlaybackIndicationServiceBase>();
        navigationServiceMock = Mock.ofType<NavigationServiceBase>();
        searchServiceMock = Mock.ofType<SearchServiceBase>();
        dateTimeMock = Mock.ofType<DateTime>();
        translatorServiceMock = Mock.ofType<TranslatorServiceBase>();
        settingsMock = new SettingsMock();
        dockServiceMock = Mock.ofType<PlaybackQueueDockService>();
        drawerMock = Mock.ofType<MatDrawer>();
        routerStub = { url: '/collection' };
        fileServiceMock = Mock.ofType<FileServiceBase>();
        dialogServiceMock = Mock.ofType<DialogServiceBase>();

        searchServiceMock
            .setup((x) =>
                x.matchesSearchText('dummy title dummy album dummy album artist dummy artist dummy.mp3 1999 dummy genre', 'dummy'),
            )
            .returns(() => true);
        searchServiceMock.setup((x) => x.matchesSearchText(It.isAny(), It.isAny())).returns(() => false);

        playbackServicePlaybackStarted = new Subject();
        const playbackServicePlaybackStarted$: Observable<PlaybackStarted> = playbackServicePlaybackStarted.asObservable();
        playbackServiceMock.setup((x) => x.playbackStarted$).returns(() => playbackServicePlaybackStarted$);

        playbackQueue = new TrackModels();
        playbackQueue.addTrack(new TrackModel(new Track('DummyPath'), dateTimeMock.object, translatorServiceMock.object, settingsMock));

        playbackServiceMock.setup((x) => x.playbackQueue).returns(() => playbackQueue);

        navigationServiceShowPlaybackQueueRequested = new Subject();
        const navigationServiceShowPlaybackQueueRequested$: Observable<void> = navigationServiceShowPlaybackQueueRequested.asObservable();
        navigationServiceMock.setup((x) => x.showPlaybackQueueRequested$).returns(() => navigationServiceShowPlaybackQueueRequested$);

        refreshPlaybackQueueListRequested = new Subject();
        const refreshPlaybackQueueListRequested$: Observable<void> = refreshPlaybackQueueListRequested.asObservable();
        navigationServiceMock.setup((x) => x.refreshPlaybackQueueListRequested$).returns(() => refreshPlaybackQueueListRequested$);
    });

    describe('constructor', () => {
        it('should create', () => {
            // Arrange

            // Act
            const component: PlaybackQueueComponent = createComponent();

            // Assert
            expect(component).toBeDefined();
        });

        it('should define playbackService', () => {
            // Arrange

            // Act
            const component: PlaybackQueueComponent = createComponent();

            // Assert
            expect(component.playbackService).toBeDefined();
        });

        it('should define contextMenuOpener', () => {
            // Arrange

            // Act
            const component: PlaybackQueueComponent = createComponent();

            // Assert
            expect(component.contextMenuOpener).toBeDefined();
        });

        it('should declare trackContextMenu', () => {
            // Arrange

            // Act
            const component: PlaybackQueueComponent = createComponent();

            // Assert
            expect(component.trackContextMenu).toBeUndefined();
        });

        it('should define selectionWatcher', () => {
            // Arrange

            // Act
            const component: PlaybackQueueComponent = createComponent();

            // Assert
            expect(component.selectionWatcher).toBeDefined();
        });

        it('should initialize shouldShowList as false', () => {
            // Arrange

            // Act
            const component: PlaybackQueueComponent = createComponent();

            // Assert
            expect(component.shouldShowList).toBeFalsy();
        });
    });

    it('defers keyboard focus until the queue viewport is available', () => {
        const component = createComponent();
        const container = document.createElement('div');
        container.innerHTML = '<button appKeyboardItem>Song</button>';
        document.body.append(container);
        const frame = jest.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
            callback(0);
            return 1;
        });
        try {
            component.focusPlayingTrack();
            component.viewPort = {
                checkViewportSize: jest.fn(),
                getRenderedRange: () => ({ start: 0, end: 1 }),
                elementRef: { nativeElement: container },
            } as unknown as CdkVirtualScrollViewport;
            expect(document.activeElement).toBe(container.firstElementChild);
        } finally {
            frame.mockRestore();
            container.remove();
        }
    });

    describe('ngOnInit', () => {
        it('should set the playing track when playback starts', () => {
            // Arrange
            const trackModel: TrackModel = new TrackModel(
                new Track('DummyPath'),
                dateTimeMock.object,
                translatorServiceMock.object,
                settingsMock,
            );
            const playbackStarted: PlaybackStarted = new PlaybackStarted(trackModel, false);
            const component: PlaybackQueueComponent = createComponent();

            // Act
            component.ngOnInit();
            playbackServicePlaybackStarted.next(playbackStarted);

            // Assert
            playbackIndicationServiceMock.verify((x) => x.setPlayingTrack(playbackQueue.tracks, trackModel), Times.once());
        });

        it('should initialize selectionWatcher using the tracks in the queue when the playback queue is shown', () => {
            // Arrange
            const component: PlaybackQueueComponent = createComponent();

            // Act
            component.ngOnInit();
            refreshPlaybackQueueListRequested.next();

            // Assert
            selectionWatcherMock.verify((x) => x.initialize(playbackQueue.tracks), Times.once());
        });

        it('should set shouldShowList to true the playback queue is shown', () => {
            // Arrange
            const component: PlaybackQueueComponent = createComponent();

            // Act
            component.ngOnInit();
            const shouldShowListBefore: boolean = component.shouldShowList;
            jest.useFakeTimers();
            refreshPlaybackQueueListRequested.next();
            jest.runAllTimers();
            const shouldShowListAfter: boolean = component.shouldShowList;

            // Assert
            expect(shouldShowListBefore).toBeFalsy();
            expect(shouldShowListAfter).toBeTruthy();
        });
    });

    describe('onTrackContextMenu', () => {
        it('should open the track context menu', () => {
            // Arrange
            const trackModel: TrackModel = new TrackModel(
                new Track('DummyPath'),
                dateTimeMock.object,
                translatorServiceMock.object,
                settingsMock,
            );
            const component: PlaybackQueueComponent = createComponent();
            const event: any = {};

            // Act
            component.onTrackContextMenu(event, trackModel);

            // Assert
            contextMenuOpenerMock.verify((x) => x.open(component.trackContextMenu, event, trackModel), Times.once());
        });
    });

    describe('setSelectedTracks', () => {
        it('should set the selected item on selectionWatcher', () => {
            // Arrange
            const component: PlaybackQueueComponent = createComponent();
            const event: any = {};
            const trackModel: TrackModel = new TrackModel(
                new Track('Path 1'),
                dateTimeMock.object,
                translatorServiceMock.object,
                settingsMock,
            );

            // Act
            component.setSelectedTracks(event, trackModel);

            // Assert
            selectionWatcherMock.verify((x) => x.setSelectedItems(event, trackModel), Times.once());
        });
    });

    describe('onRemoveFromQueue', () => {
        it('should remove selected tracks from the queue', () => {
            // Arrange
            const trackModel: TrackModel = new TrackModel(
                new Track('Path 1'),
                dateTimeMock.object,
                translatorServiceMock.object,
                settingsMock,
            );
            selectionWatcherMock.setup((x) => x.selectedItems).returns(() => [trackModel]);
            const component: PlaybackQueueComponent = createComponent();

            // Act
            component.onRemoveFromQueue();

            // Assert
            playbackServiceMock.verify((x) => x.removeFromQueue([trackModel]), Times.once());
        });
    });

    describe('clearQueue', () => {
        it('should remove all tracks from the queue', () => {
            // Arrange
            const component: PlaybackQueueComponent = createComponent();

            // Act
            component.clearQueue();

            // Assert
            playbackServiceMock.verify((x) => x.clearQueue(), Times.once());
        });
    });

    describe('filteredTracks', () => {
        it('should return all queue tracks when searchText is empty', () => {
            // Arrange
            const component: PlaybackQueueComponent = createComponent();
            component.searchText = '';

            // Act
            const filteredTracks: TrackModel[] = component.filteredTracks;

            // Assert
            expect(filteredTracks).toEqual(playbackQueue.tracks);
        });

        it('should return only matching tracks when searchText has a value', () => {
            // Arrange
            const matchingTrack: Track = new Track('Path 1');
            matchingTrack.fileName = 'dummy.mp3';
            matchingTrack.trackTitle = 'dummy title';
            matchingTrack.albumTitle = 'dummy album';
            matchingTrack.albumArtists = ';dummy album artist;';
            matchingTrack.artists = ';dummy artist;';
            matchingTrack.year = 1999;
            matchingTrack.genres = ';dummy genre;';

            const nonMatchingTrack: Track = new Track('Path 2');
            nonMatchingTrack.fileName = 'other.mp3';
            nonMatchingTrack.trackTitle = 'other title';
            nonMatchingTrack.albumTitle = 'other album';
            nonMatchingTrack.albumArtists = ';other album artist;';
            nonMatchingTrack.artists = ';other artist;';
            nonMatchingTrack.year = 2001;
            nonMatchingTrack.genres = ';other genre;';

            const matchingTrackModel: TrackModel = new TrackModel(
                matchingTrack,
                dateTimeMock.object,
                translatorServiceMock.object,
                settingsMock,
            );
            const nonMatchingTrackModel: TrackModel = new TrackModel(
                nonMatchingTrack,
                dateTimeMock.object,
                translatorServiceMock.object,
                settingsMock,
            );

            playbackQueue = new TrackModels();
            playbackQueue.addTrack(matchingTrackModel);
            playbackQueue.addTrack(nonMatchingTrackModel);
            playbackServiceMock.setup((x) => x.playbackQueue).returns(() => playbackQueue);

            const component: PlaybackQueueComponent = createComponent();
            component.searchText = 'dummy';

            // Act
            const filteredTracks: TrackModel[] = component.filteredTracks;

            // Assert
            expect(filteredTracks).toEqual([matchingTrackModel]);
        });
    });

    describe('clearSearchText', () => {
        it('should clear searchText', () => {
            // Arrange
            const component: PlaybackQueueComponent = createComponent();
            component.searchText = 'some search text';

            // Act
            component.clearSearchText();

            // Assert
            expect(component.searchText).toEqual('');
            // All timers have run, so the highlight is gone again
            expect(component.isHighlighted(playbackQueue.tracks[1])).toBeFalsy();
        });
    });

    describe('dropTrack', () => {
        it('should reorder queue when searchText is empty', () => {
            // Arrange
            playbackQueue = new TrackModels();
            for (let i = 0; i < 5; i++) {
                playbackQueue.addTrack(
                    new TrackModel(new Track(`DummyPath${i}`), dateTimeMock.object, translatorServiceMock.object, settingsMock),
                );
            }
            playbackServiceMock.setup((x) => x.playbackQueue).returns(() => playbackQueue);

            const component: PlaybackQueueComponent = createComponent();
            const event: CdkDragDrop<TrackModel[]> = {
                previousIndex: 1,
                currentIndex: 0,
                item: { data: playbackQueue.tracks[4] },
            } as CdkDragDrop<TrackModel[]>;

            // Act
            component.dropTrack(event);

            // Assert
            playbackServiceMock.verify((x) => x.reorderQueue(4, 3), Times.once());
            selectionWatcherMock.verify((x) => x.initialize(playbackQueue.tracks), Times.once());
        });

        it('should not reorder queue when searchText is not empty', () => {
            // Arrange
            const component: PlaybackQueueComponent = createComponent();
            component.searchText = 'dummy';
            const event: CdkDragDrop<TrackModel[]> = {
                previousIndex: 4,
                currentIndex: 3,
            } as CdkDragDrop<TrackModel[]>;

            // Act
            component.dropTrack(event);

            // Assert
            playbackServiceMock.verify((x) => x.reorderQueue(It.isAny(), It.isAny()), Times.never());
            selectionWatcherMock.verify((x) => x.initialize(It.isAny()), Times.never());
        });
    });

    describe('search', () => {
        it('should be collapsed by default', () => {
            expect(createComponent().isSearchShown).toBeFalsy();
        });

        it('should open and close the search box', () => {
            const component: PlaybackQueueComponent = createComponent();

            component.toggleSearch();

            expect(component.isSearchShown).toBeTruthy();

            component.toggleSearch();

            expect(component.isSearchShown).toBeFalsy();
        });

        it('should stop filtering the queue when the search box is closed', () => {
            const component: PlaybackQueueComponent = createComponent();
            component.toggleSearch();
            component.searchText = 'something';

            component.closeSearch();

            expect(component.searchText).toEqual('');
        });
    });

    describe('pinning', () => {
        it('should be possible to pin the queue from the drawer in the collection', () => {
            expect(createComponent().canPin).toBeTruthy();
        });

        it('should be possible to pin the queue from the drawer on now playing', () => {
            routerStub.url = '/nowplaying';

            expect(createComponent().canPin).toBeTruthy();
        });

        it('should not be possible to pin the queue outside of the collection and now playing', () => {
            routerStub.url = '/welcome';

            expect(createComponent().canPin).toBeFalsy();
        });

        it('should not be possible to pin a queue which is already docked', () => {
            const component: PlaybackQueueComponent = createComponent();
            component.isDocked = true;

            expect(component.canPin).toBeFalsy();
        });

        it.each([
            { isDocked: false, isTrusted: false, closes: 1 },
            { isDocked: true, isTrusted: false, closes: 0 },
            { isDocked: false, isTrusted: true, closes: 0 },
        ])('plays the selected song and closes only the keyboard-activated drawer ($isDocked, $isTrusted)', async ({ isDocked, isTrusted, closes }) => {
            const component = createComponent();
            component.isDocked = isDocked;
            const track = playbackQueue.tracks[0];
            playbackServiceMock.setup((service) => service.playQueuedTrackAsync(track)).returns(async () => {});

            await component.playQueuedTrackAsync(track, { isTrusted } as MouseEvent);

            playbackServiceMock.verify((service) => service.playQueuedTrackAsync(track), Times.once());
            drawerMock.verify((drawer) => drawer.close(), Times.exactly(closes));
        });

        it('should pin the queue and close the drawer', () => {
            createComponent().pin();

            dockServiceMock.verify((x) => x.pin(), Times.once());
            drawerMock.verify((x) => x.close(), Times.once());
        });

        it('should unpin the queue', () => {
            createComponent().unpin();

            dockServiceMock.verify((x) => x.unpin(), Times.once());
        });
    });

    describe('dropping files', () => {
        function createDragEvent(type: string): any {
            return {
                dataTransfer: { types: [type], files: [{ name: 'track.mp3' }] },
                preventDefault: jest.fn(),
                stopPropagation: jest.fn(),
            };
        }

        it('should add dropped files to the queue without letting the window handle them', async () => {
            const event: any = createDragEvent('Files');

            await createComponent().onDropAsync(event);

            fileServiceMock.verify((x) => x.addDroppedFilesToQueueAsync(It.isAny()), Times.once());
            expect(event.stopPropagation).toHaveBeenCalled();
        });

        it('should ignore anything which is not a file', async () => {
            await createComponent().onDropAsync(createDragEvent('text/plain'));

            fileServiceMock.verify((x) => x.addDroppedFilesToQueueAsync(It.isAny()), Times.never());
        });

        it('should scroll to the added files and clear the search which could hide them', async () => {
            jest.useFakeTimers();
            const component: PlaybackQueueComponent = createComponent();
            const scrollToIndex = jest.fn();
            component.viewPort = { scrollToIndex } as any;
            component.searchText = 'something';
            fileServiceMock
                .setup((x) => x.addDroppedFilesToQueueAsync(It.isAny()))
                .returns(() => {
                    playbackQueue.addTrack(
                        new TrackModel(new Track('NewPath'), dateTimeMock.object, translatorServiceMock.object, settingsMock),
                    );
                    return Promise.resolve();
                });

            await component.onDropAsync(createDragEvent('Files'));

            expect(component.isHighlighted(playbackQueue.tracks[0])).toBeFalsy();
            expect(component.isHighlighted(playbackQueue.tracks[1])).toBeTruthy();

            jest.runAllTimers();

            expect(scrollToIndex).toHaveBeenCalledWith(1, 'smooth');
            expect(component.searchText).toEqual('');
            jest.useRealTimers();
        });

        it('should not scroll when nothing was added', async () => {
            jest.useFakeTimers();
            const component: PlaybackQueueComponent = createComponent();
            const scrollToIndex = jest.fn();
            component.viewPort = { scrollToIndex } as any;

            await component.onDropAsync(createDragEvent('Files'));
            jest.runAllTimers();

            expect(scrollToIndex).not.toHaveBeenCalled();
            jest.useRealTimers();
        });
    });
});
