import { Observable, Subject } from 'rxjs';
import { IMock, It, Mock, Times } from 'typemoq';
import { AddToPlaylistMenu } from '../../add-to-playlist-menu';
import { AlbumOrder, albumOrderKey } from '../album-order';
import { AlbumsAlbumsPersister } from '../collection-albums/albums-albums-persister';
import { BaseAlbumsPersister } from '../base-albums-persister';
import { AlbumBrowserComponent, AlbumBrowserViewType } from './album-browser.component';
import { AlbumRowsGetter } from './album-rows-getter';
import { ApplicationServiceBase } from '../../../../services/application/application.service.base';
import { NativeElementProxy } from '../../../../common/native-element-proxy';
import { TranslatorServiceBase } from '../../../../services/translator/translator.service.base';
import { SelectionWatcher } from '../../selection-watcher';
import { Logger } from '../../../../common/logger';
import { ContextMenuOpener } from '../../context-menu-opener';
import { AlbumData } from '../../../../data/entities/album-data';
import { AlbumModel } from '../../../../services/album/album-model';
import { ApplicationPaths } from '../../../../common/application/application-paths';
import { PlaybackService } from '../../../../services/playback/playback.service';
import { SettingsMock } from '../../../../testing/settings-mock';
import { TrackServiceBase } from '../../../../services/track/track.service.base';
import { TrackModels } from '../../../../services/track/track-models';
import { TrackModel } from '../../../../services/track/track-model';
import { DialogServiceBase } from '../../../../services/dialog/dialog.service.base';
import { ScrollPositionService } from '../../../../services/scroll-position/scroll-position.service';
import { SearchServiceBase } from '../../../../services/search/search.service.base';
import { IndexingService } from '../../../../services/indexing/indexing.service';
import { AlbumArtworkChange } from '../../../../services/indexing/online-album-artwork-indexer';
import { LyricsServiceBase } from '../../../../services/lyrics/lyrics.service.base';
import { LyricsModel } from '../../../../services/lyrics/lyrics-model';
import { LyricsSourceType } from '../../../../common/api/lyrics/lyrics-source-type';
import { PlaybackInformationService } from '../../../../services/playback-information/playback-information.service';
import { PlaybackInformation } from '../../../../services/playback-information/playback-information';

describe('AlbumBrowserComponent', () => {
    let trackServiceMock: IMock<TrackServiceBase>;
    let playbackServiceMock: IMock<PlaybackService>;
    let dialogServiceMock: IMock<DialogServiceBase>;
    let applicationServiceMock: IMock<ApplicationServiceBase>;
    let albumRowsGetterMock: IMock<AlbumRowsGetter>;
    let nativeElementProxyMock: IMock<NativeElementProxy>;
    let translatorServiceMock: IMock<TranslatorServiceBase>;
    let selectionWatcherMock: IMock<SelectionWatcher<AlbumModel>>;
    let applicationPathsMock: IMock<ApplicationPaths>;
    let loggerMock: IMock<Logger>;
    let albumsPersisterMock: IMock<BaseAlbumsPersister>;
    let contextMenuOpenerMock: IMock<ContextMenuOpener>;
    let addToPlaylistMenuMock: IMock<AddToPlaylistMenu>;
    let lyricsServiceMock: IMock<LyricsServiceBase>;
    let playbackInformationServiceMock: IMock<PlaybackInformationService>;
    let settingsMock: SettingsMock;
    let scrollPositionServiceMock: IMock<ScrollPositionService>;
    let searchServiceMock: IMock<SearchServiceBase>;
    let indexingServiceMock: IMock<IndexingService>;
    let artworkChanged: Subject<AlbumArtworkChange>;
    let windowSizeChanged: Subject<void>;
    let mouseButtonReleased: Subject<void>;
    let windowSizeChanged$: Observable<void>;
    let mouseButtonReleased$: Observable<void>;
    let playingNextTrack$: Subject<PlaybackInformation>;
    let playingPreviousTrack$: Subject<PlaybackInformation>;
    let playingNoTrack$: Subject<PlaybackInformation>;

    function createComponent(): AlbumBrowserComponent {
        return new AlbumBrowserComponent(
            trackServiceMock.object,
            playbackServiceMock.object,
            dialogServiceMock.object,
            applicationServiceMock.object,
            albumRowsGetterMock.object,
            nativeElementProxyMock.object,
            selectionWatcherMock.object,
            contextMenuOpenerMock.object,
            addToPlaylistMenuMock.object,
            settingsMock,
            lyricsServiceMock.object,
            playbackInformationServiceMock.object,
            loggerMock.object,
            scrollPositionServiceMock.object,
            searchServiceMock.object,
            indexingServiceMock.object,
        );
    }

    beforeEach(() => {
        trackServiceMock = Mock.ofType<TrackServiceBase>();
        playbackServiceMock = Mock.ofType<PlaybackService>();
        dialogServiceMock = Mock.ofType<DialogServiceBase>();
        applicationServiceMock = Mock.ofType<ApplicationServiceBase>();
        albumRowsGetterMock = Mock.ofType<AlbumRowsGetter>();
        nativeElementProxyMock = Mock.ofType<NativeElementProxy>();
        translatorServiceMock = Mock.ofType<TranslatorServiceBase>();
        selectionWatcherMock = Mock.ofType<SelectionWatcher<AlbumModel>>();
        applicationPathsMock = Mock.ofType<ApplicationPaths>();
        loggerMock = Mock.ofType<Logger>();
        albumsPersisterMock = Mock.ofType<BaseAlbumsPersister>();
        contextMenuOpenerMock = Mock.ofType<ContextMenuOpener>();
        addToPlaylistMenuMock = Mock.ofType<AddToPlaylistMenu>();
        lyricsServiceMock = Mock.ofType<LyricsServiceBase>();
        playbackInformationServiceMock = Mock.ofType<PlaybackInformationService>();
        settingsMock = new SettingsMock();
        scrollPositionServiceMock = Mock.ofType<ScrollPositionService>();
        searchServiceMock = Mock.ofType<SearchServiceBase>();
        indexingServiceMock = Mock.ofType<IndexingService>();
        artworkChanged = new Subject<AlbumArtworkChange>();
        indexingServiceMock.setup((x) => x.albumArtworkChanged$).returns(() => artworkChanged.asObservable());
        searchServiceMock.setup((x) => x.delayedSearchTextChanged$).returns(() => new Subject<string>().asObservable());
        windowSizeChanged = new Subject();
        mouseButtonReleased = new Subject();
        windowSizeChanged$ = windowSizeChanged.asObservable();
        mouseButtonReleased$ = mouseButtonReleased.asObservable();
        playingNextTrack$ = new Subject();
        playingPreviousTrack$ = new Subject();
        playingNoTrack$ = new Subject();
        applicationServiceMock.setup((x) => x.windowSizeChanged$).returns(() => windowSizeChanged$);
        applicationServiceMock.setup((x) => x.mouseButtonReleased$).returns(() => mouseButtonReleased$);
        playbackInformationServiceMock.setup((x) => x.playingNextTrack$).returns(() => playingNextTrack$.asObservable());
        playbackInformationServiceMock.setup((x) => x.playingPreviousTrack$).returns(() => playingPreviousTrack$.asObservable());
        playbackInformationServiceMock.setup((x) => x.playingNoTrack$).returns(() => playingNoTrack$.asObservable());
    });

    describe('constructor', () => {
        it('should create', () => {
            // Arrange

            // Act
            const component: AlbumBrowserComponent = createComponent();

            // Assert
            expect(component).toBeDefined();
        });

        it('updates only the matching album without rebuilding rows', () => {
            const component = createComponent();
            const first = new AlbumData();
            first.albumKey = 'first';
            const second = new AlbumData();
            second.albumKey = 'second';
            component.albums = [
                new AlbumModel(first, translatorServiceMock.object, applicationPathsMock.object),
                new AlbumModel(second, translatorServiceMock.object, applicationPathsMock.object),
            ];
            component.ngOnInit();
            artworkChanged.next({ albumKey: 'second', artworkId: 'new-cover' });
            expect(component.albums[0].artworkId).toBeUndefined();
            expect(component.albums[1].artworkId).toBe('new-cover');
            albumRowsGetterMock.verify((x) => x.getAlbumRows(It.isAny(), It.isAny(), It.isAny(), It.isAny(), It.isAny()), Times.never());
            component.ngOnDestroy();
        });

        it('should define albumRows as empty', () => {
            // Arrange

            // Act
            const component: AlbumBrowserComponent = createComponent();

            // Assert
            expect(component.albumRows).toBeDefined();
            expect(component.albumRows.length).toEqual(0);
        });

        it('should declare albumBrowserElement', () => {
            // Arrange

            // Act
            const component: AlbumBrowserComponent = createComponent();

            // Assert
            expect(component.albumBrowserElement).toBeUndefined();
        });

        it('should declare selectedAlbumOrder', () => {
            // Arrange

            // Act
            const component: AlbumBrowserComponent = createComponent();

            // Assert
            expect(component.selectedAlbumOrder).toBeUndefined();
        });

        it('should declare albumsPersister', () => {
            // Arrange

            // Act
            const component: AlbumBrowserComponent = createComponent();

            // Assert
            expect(component.albumsPersister).toBeUndefined();
        });

        it('should define playbackService', () => {
            // Arrange

            // Act
            const component: AlbumBrowserComponent = createComponent();

            // Assert
            expect(component.playbackService).toBeDefined();
        });

        it('should define selectionWatcher', () => {
            // Arrange

            // Act
            const component: AlbumBrowserComponent = createComponent();

            // Assert
            expect(component.selectionWatcher).toBeDefined();
        });

        it('should define contextMenuOpener', () => {
            // Arrange

            // Act
            const component: AlbumBrowserComponent = createComponent();

            // Assert
            expect(component.contextMenuOpener).toBeDefined();
        });

        it('should define addToPlaylistMenu', () => {
            // Arrange

            // Act
            const component: AlbumBrowserComponent = createComponent();

            // Assert
            expect(component.addToPlaylistMenu).toBeDefined();
        });

        it('should define albumOrderKey', () => {
            // Arrange

            // Act
            const component: AlbumBrowserComponent = createComponent();

            // Assert
            expect(component.albumOrderKey).toEqual(albumOrderKey);
        });

        it('should define albumOrders', () => {
            // Arrange

            // Act
            const component: AlbumBrowserComponent = createComponent();

            // Assert
            expect(component.albumOrders).toEqual([
                AlbumOrder.byAlbumTitleAscending,
                AlbumOrder.byAlbumTitleDescending,
                AlbumOrder.byRecentActivity,
                AlbumOrder.byDateAdded,
                AlbumOrder.byDateCreated,
                AlbumOrder.byAlbumArtist,
                AlbumOrder.byDiscography,
                AlbumOrder.byYearAscending,
                AlbumOrder.byYearDescending,
                AlbumOrder.byLastPlayed,
                AlbumOrder.random,
                AlbumOrder.byFolder,
            ]);
        });
    });

    describe('albums', () => {
        it('should set and get the albums', () => {
            // Arrange
            const albumData1: AlbumData = new AlbumData();
            const albumData2: AlbumData = new AlbumData();
            const album1: AlbumModel = new AlbumModel(albumData1, translatorServiceMock.object, applicationPathsMock.object);
            const album2: AlbumModel = new AlbumModel(albumData2, translatorServiceMock.object, applicationPathsMock.object);
            const albums: AlbumModel[] = [album1, album2];
            nativeElementProxyMock.setup((x) => x.getElementWidth(It.isAny())).returns(() => 500);
            const component: AlbumBrowserComponent = createComponent();
            component.selectedAlbumOrder = AlbumOrder.byAlbumArtist;
            component.albumsPersister = albumsPersisterMock.object;

            // Act
            component.albums = albums;

            // Assert
            expect(component.albums).toBe(albums);
        });

        it('should initialize selectionWatcher using albums', () => {
            // Arrange
            const albumData1: AlbumData = new AlbumData();
            const albumData2: AlbumData = new AlbumData();
            const album1: AlbumModel = new AlbumModel(albumData1, translatorServiceMock.object, applicationPathsMock.object);
            const album2: AlbumModel = new AlbumModel(albumData2, translatorServiceMock.object, applicationPathsMock.object);
            const albums: AlbumModel[] = [album1, album2];
            nativeElementProxyMock.setup((x) => x.getElementWidth(It.isAny())).returns(() => 500);
            const component: AlbumBrowserComponent = createComponent();
            component.selectedAlbumOrder = AlbumOrder.byAlbumArtist;
            component.albumsPersister = albumsPersisterMock.object;

            // Act
            component.albums = albums;

            // Assert
            selectionWatcherMock.verify((x) => x.initialize(albums, false), Times.exactly(1));
        });
    });

    describe('ngOnChanges', () => {
        it('should not order the albums when give no changes for albumsPersister and albums', () => {
            // Arrange
            const albumData1: AlbumData = new AlbumData();
            const albumData2: AlbumData = new AlbumData();
            const album1: AlbumModel = new AlbumModel(albumData1, translatorServiceMock.object, applicationPathsMock.object);
            const album2: AlbumModel = new AlbumModel(albumData2, translatorServiceMock.object, applicationPathsMock.object);
            const albums: AlbumModel[] = [album1, album2];
            nativeElementProxyMock.setup((x) => x.getElementWidth(It.isAny())).returns(() => 500);
            const component: AlbumBrowserComponent = createComponent();
            albumsPersisterMock.setup((x) => x.getSelectedAlbumOrder()).returns(() => AlbumOrder.byAlbumArtist);
            component.selectedAlbumOrder = AlbumOrder.byAlbumArtist;
            component.albumsPersister = albumsPersisterMock.object;
            component.albums = albums;

            // Act
            component.ngOnChanges({});

            // Assert
            albumRowsGetterMock.verify((x) => x.getAlbumRows(It.isAny(), It.isAny(), It.isAny(), It.isAny(), It.isAny()), Times.never());
        });

        it('should not order the albums given changes for albumsPersister and albumsPersister is undefined', () => {
            // Arrange
            const albumData1: AlbumData = new AlbumData();
            const albumData2: AlbumData = new AlbumData();
            const album1: AlbumModel = new AlbumModel(albumData1, translatorServiceMock.object, applicationPathsMock.object);
            const album2: AlbumModel = new AlbumModel(albumData2, translatorServiceMock.object, applicationPathsMock.object);
            const albums: AlbumModel[] = [album1, album2];
            nativeElementProxyMock.setup((x) => x.getElementWidth(It.isAny())).returns(() => 500);
            const component: AlbumBrowserComponent = createComponent();
            albumsPersisterMock.setup((x) => x.getSelectedAlbumOrder()).returns(() => AlbumOrder.byAlbumArtist);
            component.selectedAlbumOrder = AlbumOrder.byAlbumArtist;
            component.albums = albums;

            const albumsPersisterChanges: any = { albumsPersister: { currentValue: albumsPersisterMock.object } };
            const albumsChanges: any = { albums: { currentValue: albums } };

            // Act
            component.ngOnChanges({ albumsPersister: albumsPersisterChanges, albums: albumsChanges });

            // Assert
            albumRowsGetterMock.verify((x) => x.getAlbumRows(It.isAny(), It.isAny(), It.isAny(), It.isAny(), It.isAny()), Times.never());
        });

        it('should order the albums given changes for albumsPersister and albums if albumsPersister is not undefined', () => {
            // Arrange
            const albumData1: AlbumData = new AlbumData();
            const albumData2: AlbumData = new AlbumData();
            const album1: AlbumModel = new AlbumModel(albumData1, translatorServiceMock.object, applicationPathsMock.object);
            const album2: AlbumModel = new AlbumModel(albumData2, translatorServiceMock.object, applicationPathsMock.object);
            const albums: AlbumModel[] = [album1, album2];
            nativeElementProxyMock.setup((x) => x.getElementWidth(It.isAny())).returns(() => 500);
            const component: AlbumBrowserComponent = createComponent();
            albumsPersisterMock.setup((x) => x.getSelectedAlbumOrder()).returns(() => AlbumOrder.byAlbumArtist);
            component.selectedAlbumOrder = AlbumOrder.byAlbumArtist;
            component.albumsPersister = albumsPersisterMock.object;
            component.albums = albums;

            const albumsPersisterChanges: any = { albumsPersister: { currentValue: albumsPersisterMock.object } };
            const albumsChanges: any = { albums: { currentValue: albums } };

            // Act
            component.ngOnChanges({ albumsPersister: albumsPersisterChanges, albums: albumsChanges });

            // Assert
            albumRowsGetterMock.verify((x) => x.getAlbumRows(It.isAny(), albums, AlbumOrder.byAlbumArtist, false, 134), Times.exactly(1));
        });

        it('should apply the selected albums', () => {
            // Arrange
            const albumData1: AlbumData = new AlbumData();
            albumData1.albumKey = 'albumKey1';
            const albumData2: AlbumData = new AlbumData();
            albumData2.albumKey = 'albumKey2';
            const album1: AlbumModel = new AlbumModel(albumData1, translatorServiceMock.object, applicationPathsMock.object);
            const album2: AlbumModel = new AlbumModel(albumData2, translatorServiceMock.object, applicationPathsMock.object);
            const albums: AlbumModel[] = [album1, album2];
            nativeElementProxyMock.setup((x) => x.getElementWidth(It.isAny())).returns(() => 500);
            const component: AlbumBrowserComponent = createComponent();
            albumsPersisterMock.setup((x) => x.getSelectedAlbumOrder()).returns(() => AlbumOrder.byAlbumArtist);
            albumsPersisterMock.setup((x) => x.getSelectedAlbums(albums)).returns(() => [album2]);
            component.selectedAlbumOrder = AlbumOrder.byAlbumArtist;
            component.albumsPersister = albumsPersisterMock.object;
            component.albums = albums;

            const albumsPersisterChanges: any = { albumsPersister: { currentValue: albumsPersisterMock.object } };
            const albumsChanges: any = { albums: { currentValue: albums } };

            // Act
            component.ngOnChanges({ albumsPersister: albumsPersisterChanges, albums: albumsChanges });

            // Assert
            expect(albums[0].isSelected).toBeFalsy();
            expect(albums[1].isSelected).toBeTruthy();
        });
    });

    describe('ngAfterViewInit', () => {
        it('should fill the album rows on window size changed if the available width has changed', () => {
            // Arrange
            const albumData1: AlbumData = new AlbumData();
            const albumData2: AlbumData = new AlbumData();
            const album1: AlbumModel = new AlbumModel(albumData1, translatorServiceMock.object, applicationPathsMock.object);
            const album2: AlbumModel = new AlbumModel(albumData2, translatorServiceMock.object, applicationPathsMock.object);
            const albums: AlbumModel[] = [album1, album2];
            nativeElementProxyMock.setup((x) => x.getElementWidth(It.isAny())).returns(() => 500);
            albumsPersisterMock.setup((x) => x.getSelectedAlbumOrder()).returns(() => AlbumOrder.byAlbumArtist);
            const component: AlbumBrowserComponent = createComponent();
            component.albumsPersister = albumsPersisterMock.object;
            component.selectedAlbumOrder = AlbumOrder.byAlbumArtist;
            component.albums = albums;
            component.albumBrowserElement = { nativeElement: {} };

            jest.useFakeTimers();
            component.ngAfterViewInit();
            jest.runAllTimers();

            albumRowsGetterMock.reset();
            nativeElementProxyMock.reset();
            nativeElementProxyMock.setup((x) => x.getElementWidth(It.isAny())).returns(() => 600);

            // Act
            jest.useFakeTimers();
            windowSizeChanged.next();
            jest.runAllTimers();

            // Assert
            albumRowsGetterMock.verify((x) => x.getAlbumRows(600, albums, AlbumOrder.byAlbumArtist, false, 134), Times.exactly(1));
        });

        it('should not fill the album rows on window size changed if the available width has not changed', () => {
            // Arrange
            const albumData1: AlbumData = new AlbumData();
            const albumData2: AlbumData = new AlbumData();
            const album1: AlbumModel = new AlbumModel(albumData1, translatorServiceMock.object, applicationPathsMock.object);
            const album2: AlbumModel = new AlbumModel(albumData2, translatorServiceMock.object, applicationPathsMock.object);
            const albums: AlbumModel[] = [album1, album2];
            nativeElementProxyMock.setup((x) => x.getElementWidth(It.isAny())).returns(() => 500);
            albumsPersisterMock.setup((x) => x.getSelectedAlbumOrder()).returns(() => AlbumOrder.byAlbumArtist);
            const component: AlbumBrowserComponent = createComponent();
            component.albumsPersister = albumsPersisterMock.object;
            component.selectedAlbumOrder = AlbumOrder.byAlbumArtist;
            component.albums = albums;
            component.albumBrowserElement = { nativeElement: {} };

            jest.useFakeTimers();
            component.ngAfterViewInit();
            jest.runAllTimers();

            albumRowsGetterMock.reset();

            // Act
            jest.useFakeTimers();
            windowSizeChanged.next();
            jest.runAllTimers();

            // Assert
            albumRowsGetterMock.verify(
                (x) => x.getAlbumRows(It.isAny(), albums, AlbumOrder.byAlbumArtist, It.isAny(), It.isAny()),
                Times.never(),
            );
        });

        it('should fill the album rows on mouse button released if the available width has changed', () => {
            // Arrange
            const albumData1: AlbumData = new AlbumData();
            const albumData2: AlbumData = new AlbumData();
            const album1: AlbumModel = new AlbumModel(albumData1, translatorServiceMock.object, applicationPathsMock.object);
            const album2: AlbumModel = new AlbumModel(albumData2, translatorServiceMock.object, applicationPathsMock.object);
            const albums: AlbumModel[] = [album1, album2];
            nativeElementProxyMock.setup((x) => x.getElementWidth(It.isAny())).returns(() => 500);
            albumsPersisterMock.setup((x) => x.getSelectedAlbumOrder()).returns(() => AlbumOrder.byAlbumArtist);
            const component: AlbumBrowserComponent = createComponent();
            component.albumsPersister = albumsPersisterMock.object;
            component.selectedAlbumOrder = AlbumOrder.byAlbumArtist;
            component.albums = albums;
            component.albumBrowserElement = { nativeElement: {} };

            jest.useFakeTimers();
            component.ngAfterViewInit();
            jest.runAllTimers();

            albumRowsGetterMock.reset();
            nativeElementProxyMock.reset();
            nativeElementProxyMock.setup((x) => x.getElementWidth(It.isAny())).returns(() => 600);

            // Act
            jest.useFakeTimers();
            mouseButtonReleased.next();
            jest.runAllTimers();

            // Assert
            albumRowsGetterMock.verify((x) => x.getAlbumRows(600, albums, AlbumOrder.byAlbumArtist, false, 134), Times.exactly(1));
        });

        it('should not fill the album rows on mouse button released if the available width has not changed', () => {
            // Arrange
            const albumData1: AlbumData = new AlbumData();
            const albumData2: AlbumData = new AlbumData();
            const album1: AlbumModel = new AlbumModel(albumData1, translatorServiceMock.object, applicationPathsMock.object);
            const album2: AlbumModel = new AlbumModel(albumData2, translatorServiceMock.object, applicationPathsMock.object);
            const albums: AlbumModel[] = [album1, album2];
            nativeElementProxyMock.setup((x) => x.getElementWidth(It.isAny())).returns(() => 0);
            albumsPersisterMock.setup((x) => x.getSelectedAlbumOrder()).returns(() => AlbumOrder.byAlbumArtist);
            const component: AlbumBrowserComponent = createComponent();
            component.selectedAlbumOrder = AlbumOrder.byAlbumArtist;
            component.albumsPersister = albumsPersisterMock.object;
            component.albums = albums;
            component.albumBrowserElement = { nativeElement: {} };

            jest.useFakeTimers();
            component.ngAfterViewInit();
            jest.runAllTimers();

            albumRowsGetterMock.reset();
            // Act
            jest.useFakeTimers();
            mouseButtonReleased.next();
            jest.runAllTimers();

            // Assert
            albumRowsGetterMock.verify(
                (x) => x.getAlbumRows(It.isAny(), albums, AlbumOrder.byAlbumArtist, It.isAny(), It.isAny()),
                Times.never(),
            );
        });
    });

    describe('setSelectedAlbums', () => {
        it('should set the selected items on selectionWatcher', () => {
            // Arrange
            const albumData1: AlbumData = new AlbumData();
            const album1: AlbumModel = new AlbumModel(albumData1, translatorServiceMock.object, applicationPathsMock.object);
            const event: any = {};
            const component: AlbumBrowserComponent = createComponent();
            component.albumsPersister = albumsPersisterMock.object;

            // Act
            component.setSelectedAlbums(event, album1);

            // Assert
            selectionWatcherMock.verify((x) => x.setSelectedItems(event, album1), Times.exactly(1));
        });

        it('should persist the selected albums', () => {
            // Arrange
            const albumData1: AlbumData = new AlbumData();
            const albumData2: AlbumData = new AlbumData();
            const album1: AlbumModel = new AlbumModel(albumData1, translatorServiceMock.object, applicationPathsMock.object);
            const album2: AlbumModel = new AlbumModel(albumData2, translatorServiceMock.object, applicationPathsMock.object);
            const albums: AlbumModel[] = [album1, album2];
            const event: any = {};
            selectionWatcherMock.setup((x) => x.selectedItems).returns(() => albums);
            const component: AlbumBrowserComponent = createComponent();
            component.albumsPersister = albumsPersisterMock.object;

            // Act
            component.setSelectedAlbums(event, album1);

            // Assert
            albumsPersisterMock.verify((x) => x.setSelectedAlbums(albums), Times.exactly(1));
        });
    });

    describe('applyAlbumOrder', () => {
        it('should fill the album rows', () => {
            // Arrange
            const albumData1: AlbumData = new AlbumData();
            const albumData2: AlbumData = new AlbumData();
            const album1: AlbumModel = new AlbumModel(albumData1, translatorServiceMock.object, applicationPathsMock.object);
            const album2: AlbumModel = new AlbumModel(albumData2, translatorServiceMock.object, applicationPathsMock.object);
            const albums: AlbumModel[] = [album1, album2];
            nativeElementProxyMock.setup((x) => x.getElementWidth(It.isAny())).returns(() => 500);
            const component: AlbumBrowserComponent = createComponent();
            albumsPersisterMock.setup((x) => x.getSelectedAlbumOrder()).returns(() => AlbumOrder.byAlbumArtist);
            component.selectedAlbumOrder = AlbumOrder.random;
            component.albumsPersister = albumsPersisterMock.object;

            component.albums = albums;
            albumRowsGetterMock.reset();

            // Act
            component.applyAlbumOrder(AlbumOrder.byYearAscending);

            // Assert
            albumRowsGetterMock.verify((x) => x.getAlbumRows(It.isAny(), albums, AlbumOrder.byYearAscending, false, 134), Times.exactly(1));
        });

        it('should apply the selected albums', () => {
            // Arrange
            const albumData1: AlbumData = new AlbumData();
            albumData1.albumKey = 'albumKey1';
            const albumData2: AlbumData = new AlbumData();
            albumData2.albumKey = 'albumKey2';
            const album1: AlbumModel = new AlbumModel(albumData1, translatorServiceMock.object, applicationPathsMock.object);
            const album2: AlbumModel = new AlbumModel(albumData2, translatorServiceMock.object, applicationPathsMock.object);
            const albums: AlbumModel[] = [album1, album2];
            nativeElementProxyMock.setup((x) => x.getElementWidth(It.isAny())).returns(() => 500);
            const component: AlbumBrowserComponent = createComponent();
            albumsPersisterMock.setup((x) => x.getSelectedAlbumOrder()).returns(() => AlbumOrder.byAlbumArtist);
            albumsPersisterMock.setup((x) => x.getSelectedAlbums(albums)).returns(() => [album2]);
            component.selectedAlbumOrder = AlbumOrder.random;
            component.albumsPersister = albumsPersisterMock.object;

            component.albums = albums;
            albums[0].isSelected = false;
            albums[1].isSelected = false;

            // Act
            component.applyAlbumOrder(AlbumOrder.byAlbumArtist);

            // Assert
            expect(albums[0].isSelected).toBeFalsy();
            expect(albums[1].isSelected).toBeTruthy();
        });

        it('should restore folder order on reopening and allow switching back to title order', () => {
            albumRowsGetterMock.setup((x) => x.getAlbumRows(It.isAny(), It.isAny(), It.isAny(), It.isAny(), It.isAny())).returns(() => []);
            const component = createComponent();
            component.albums = [];
            component.albumsPersister = new AlbumsAlbumsPersister(settingsMock, loggerMock.object);
            component.applyAlbumOrder(AlbumOrder.byFolder);

            const reopened = createComponent();
            reopened.albums = [];
            reopened.albumsPersister = new AlbumsAlbumsPersister(settingsMock, loggerMock.object);
            expect(reopened.selectedAlbumOrder).toBe(AlbumOrder.byFolder);

            reopened.applyAlbumOrder(AlbumOrder.byAlbumTitleAscending);
            expect(reopened.selectedAlbumOrder).toBe(AlbumOrder.byAlbumTitleAscending);
            expect(settingsMock.albumsTabSelectedAlbumOrder).toBe('byAlbumTitleAscending');
        });

        it('should persist the selected album order', () => {
            // Arrange
            const albumData1: AlbumData = new AlbumData();
            const albumData2: AlbumData = new AlbumData();
            const album1: AlbumModel = new AlbumModel(albumData1, translatorServiceMock.object, applicationPathsMock.object);
            const album2: AlbumModel = new AlbumModel(albumData2, translatorServiceMock.object, applicationPathsMock.object);
            const albums: AlbumModel[] = [album1, album2];
            nativeElementProxyMock.setup((x) => x.getElementWidth(It.isAny())).returns(() => 500);
            const component: AlbumBrowserComponent = createComponent();
            albumsPersisterMock.setup((x) => x.getSelectedAlbumOrder()).returns(() => AlbumOrder.byAlbumArtist);
            component.selectedAlbumOrder = AlbumOrder.random;
            component.albumsPersister = albumsPersisterMock.object;

            component.albums = albums;
            albumRowsGetterMock.reset();

            // Act
            component.applyAlbumOrder(AlbumOrder.byAlbumArtist);

            // Assert
            albumsPersisterMock.verify((x) => x.setSelectedAlbumOrder(AlbumOrder.byAlbumArtist), Times.exactly(1));
        });
    });

    describe('albumsPersister', () => {
        it('should set and return albumsPersister', () => {
            // Arrange
            const component: AlbumBrowserComponent = createComponent();
            component.albumsPersister = albumsPersisterMock.object;

            // Act
            const persister: BaseAlbumsPersister = component.albumsPersister;

            // Assert
            expect(persister).toBe(albumsPersisterMock.object);
        });

        it('should set the selected album order', () => {
            // Arrange
            const component: AlbumBrowserComponent = createComponent();
            component.selectedAlbumOrder = AlbumOrder.byAlbumArtist;
            albumsPersisterMock.reset();
            albumsPersisterMock.setup((x) => x.getSelectedAlbumOrder()).returns(() => AlbumOrder.byAlbumTitleAscending);

            // Act
            component.albumsPersister = albumsPersisterMock.object;

            // Assert
            expect(component.selectedAlbumOrder).toEqual(AlbumOrder.byAlbumTitleAscending);
        });
    });

    describe('onAddToQueueAsync', () => {
        it('should add the selected album to the queue', async () => {
            // Arrange
            const albumData1: AlbumData = new AlbumData();
            const album1: AlbumModel = new AlbumModel(albumData1, translatorServiceMock.object, applicationPathsMock.object);
            const component: AlbumBrowserComponent = createComponent();

            // Act
            await component.onAddToQueueAsync(album1);

            // Assert
            playbackServiceMock.verify((x) => x.addAlbumToQueueAsync(album1), Times.once());
        });
    });

    describe('onShuffleAndPlayAsync', () => {
        it('should force shuffle and play the selected album', async () => {
            // Arrange
            const albumData1: AlbumData = new AlbumData();
            const album1: AlbumModel = new AlbumModel(albumData1, translatorServiceMock.object, applicationPathsMock.object);
            const component: AlbumBrowserComponent = createComponent();

            // Act
            await component.onShuffleAndPlayAsync(album1);

            // Assert
            playbackServiceMock.verify((x) => x.forceShuffled(), Times.once());
            playbackServiceMock.verify((x) => x.enqueueAndPlayAlbumAsync(album1), Times.once());
        });
    });

    describe('onEditAsync', () => {
        it('should open edit albums dialog for selected albums', async () => {
            // Arrange
            const albumData1: AlbumData = new AlbumData();
            const albumData2: AlbumData = new AlbumData();
            const album1: AlbumModel = new AlbumModel(albumData1, translatorServiceMock.object, applicationPathsMock.object);
            const album2: AlbumModel = new AlbumModel(albumData2, translatorServiceMock.object, applicationPathsMock.object);
            const selectedAlbums: AlbumModel[] = [album1, album2];
            selectionWatcherMock.setup((x) => x.selectedItems).returns(() => selectedAlbums);
            const component: AlbumBrowserComponent = createComponent();

            // Act
            await component.onEditAsync(album1);

            // Assert
            dialogServiceMock.verify((x) => x.showEditAlbumsAsync(selectedAlbums), Times.once());
        });

        it('should open edit albums dialog for context album when no albums are selected', async () => {
            // Arrange
            const albumData1: AlbumData = new AlbumData();
            const album1: AlbumModel = new AlbumModel(albumData1, translatorServiceMock.object, applicationPathsMock.object);
            selectionWatcherMock.setup((x) => x.selectedItems).returns(() => []);
            const component: AlbumBrowserComponent = createComponent();

            // Act
            await component.onEditAsync(album1);

            // Assert
            dialogServiceMock.verify((x) => x.showEditAlbumsAsync([album1]), Times.once());
        });
    });

    describe('ngOnInit', () => {
        it('should initialize useCompactYearView from settings', () => {
            // Arrange
            settingsMock.useCompactYearView = true;
            const component: AlbumBrowserComponent = createComponent();

            // Act
            component.ngOnInit();

            // Assert
            expect(component.useCompactYearView).toBe(true);
        });

        it('should initialize useCompactYearView as false when settings is false', () => {
            // Arrange
            settingsMock.useCompactYearView = false;
            const component: AlbumBrowserComponent = createComponent();

            // Act
            component.ngOnInit();

            // Assert
            expect(component.useCompactYearView).toBe(false);
        });

        it('should initialize albumCoverSize from settings', () => {
            // Arrange
            settingsMock.albumCoverSize = 200;
            const component: AlbumBrowserComponent = createComponent();

            // Act
            component.ngOnInit();

            // Assert
            expect(component.albumCoverSize).toBe(200);
        });
    });

    describe('toggleYearView', () => {
        it('should toggle useCompactYearView from false to true', () => {
            // Arrange
            const albumData1: AlbumData = new AlbumData();
            const albumData2: AlbumData = new AlbumData();
            const album1: AlbumModel = new AlbumModel(albumData1, translatorServiceMock.object, applicationPathsMock.object);
            const album2: AlbumModel = new AlbumModel(albumData2, translatorServiceMock.object, applicationPathsMock.object);
            const albums: AlbumModel[] = [album1, album2];
            nativeElementProxyMock.setup((x) => x.getElementWidth(It.isAny())).returns(() => 500);
            albumsPersisterMock.setup((x) => x.getSelectedAlbumOrder()).returns(() => AlbumOrder.byYearAscending);
            settingsMock.useCompactYearView = false;
            const component: AlbumBrowserComponent = createComponent();
            component.ngOnInit();
            component.albumsPersister = albumsPersisterMock.object;
            component.albums = albums;
            albumRowsGetterMock.reset();

            // Act
            component.toggleYearView();

            // Assert
            expect(component.useCompactYearView).toBe(true);
        });

        it('should toggle useCompactYearView from true to false', () => {
            // Arrange
            const albumData1: AlbumData = new AlbumData();
            const albumData2: AlbumData = new AlbumData();
            const album1: AlbumModel = new AlbumModel(albumData1, translatorServiceMock.object, applicationPathsMock.object);
            const album2: AlbumModel = new AlbumModel(albumData2, translatorServiceMock.object, applicationPathsMock.object);
            const albums: AlbumModel[] = [album1, album2];
            nativeElementProxyMock.setup((x) => x.getElementWidth(It.isAny())).returns(() => 500);
            albumsPersisterMock.setup((x) => x.getSelectedAlbumOrder()).returns(() => AlbumOrder.byYearAscending);
            settingsMock.useCompactYearView = true;
            const component: AlbumBrowserComponent = createComponent();
            component.ngOnInit();
            component.albumsPersister = albumsPersisterMock.object;
            component.albums = albums;
            albumRowsGetterMock.reset();

            // Act
            component.toggleYearView();

            // Assert
            expect(component.useCompactYearView).toBe(false);
        });

        it('should save useCompactYearView to settings when toggling from false to true', () => {
            // Arrange
            const albumData1: AlbumData = new AlbumData();
            const albumData2: AlbumData = new AlbumData();
            const album1: AlbumModel = new AlbumModel(albumData1, translatorServiceMock.object, applicationPathsMock.object);
            const album2: AlbumModel = new AlbumModel(albumData2, translatorServiceMock.object, applicationPathsMock.object);
            const albums: AlbumModel[] = [album1, album2];
            nativeElementProxyMock.setup((x) => x.getElementWidth(It.isAny())).returns(() => 500);
            albumsPersisterMock.setup((x) => x.getSelectedAlbumOrder()).returns(() => AlbumOrder.byYearAscending);
            settingsMock.useCompactYearView = false;
            const component: AlbumBrowserComponent = createComponent();
            component.ngOnInit();
            component.albumsPersister = albumsPersisterMock.object;
            component.albums = albums;
            albumRowsGetterMock.reset();

            // Act
            component.toggleYearView();

            // Assert
            expect(settingsMock.useCompactYearView).toBe(true);
        });

        it('should save useCompactYearView to settings when toggling from true to false', () => {
            // Arrange
            const albumData1: AlbumData = new AlbumData();
            const albumData2: AlbumData = new AlbumData();
            const album1: AlbumModel = new AlbumModel(albumData1, translatorServiceMock.object, applicationPathsMock.object);
            const album2: AlbumModel = new AlbumModel(albumData2, translatorServiceMock.object, applicationPathsMock.object);
            const albums: AlbumModel[] = [album1, album2];
            nativeElementProxyMock.setup((x) => x.getElementWidth(It.isAny())).returns(() => 500);
            albumsPersisterMock.setup((x) => x.getSelectedAlbumOrder()).returns(() => AlbumOrder.byYearAscending);
            settingsMock.useCompactYearView = true;
            const component: AlbumBrowserComponent = createComponent();
            component.ngOnInit();
            component.albumsPersister = albumsPersisterMock.object;
            component.albums = albums;
            albumRowsGetterMock.reset();

            // Act
            component.toggleYearView();

            // Assert
            expect(settingsMock.useCompactYearView).toBe(false);
        });

        it('should reorder albums after toggling', () => {
            // Arrange
            const albumData1: AlbumData = new AlbumData();
            const albumData2: AlbumData = new AlbumData();
            const album1: AlbumModel = new AlbumModel(albumData1, translatorServiceMock.object, applicationPathsMock.object);
            const album2: AlbumModel = new AlbumModel(albumData2, translatorServiceMock.object, applicationPathsMock.object);
            const albums: AlbumModel[] = [album1, album2];
            nativeElementProxyMock.setup((x) => x.getElementWidth(It.isAny())).returns(() => 500);
            albumsPersisterMock.setup((x) => x.getSelectedAlbumOrder()).returns(() => AlbumOrder.byYearAscending);
            settingsMock.useCompactYearView = false;
            const component: AlbumBrowserComponent = createComponent();
            component.ngOnInit();
            component.albumsPersister = albumsPersisterMock.object;
            component.albums = albums;
            albumRowsGetterMock.reset();

            // Act
            component.toggleYearView();

            // Assert
            albumRowsGetterMock.verify((x) => x.getAlbumRows(It.isAny(), albums, AlbumOrder.byYearAscending, true, 134), Times.exactly(1));
        });
    });

    describe('setAlbumCoverSize', () => {
        it('should save the album cover size, update the row height and reorder albums', () => {
            // Arrange
            const albums: AlbumModel[] = [new AlbumModel(new AlbumData(), translatorServiceMock.object, applicationPathsMock.object)];
            albumsPersisterMock.setup((x) => x.getSelectedAlbumOrder()).returns(() => AlbumOrder.byAlbumArtist);
            const component: AlbumBrowserComponent = createComponent();
            component.ngOnInit();
            component.albumsPersister = albumsPersisterMock.object;
            component.albums = albums;
            albumRowsGetterMock.reset();

            // Act
            component.setAlbumCoverSize(180);

            // Assert
            expect(component.albumCoverSize).toBe(180);
            expect(component.albumRowHeight).toBe(246);
            expect(settingsMock.albumCoverSize).toBe(180);
            albumRowsGetterMock.verify((x) => x.getAlbumRows(It.isAny(), albums, AlbumOrder.byAlbumArtist, It.isAny(), 184), Times.once());
        });
    });

    describe('shuffleAllAsync', () => {
        it('should force shuffle and play all tracks', async () => {
            // Arrange
            const albumData: AlbumData = new AlbumData();
            albumData.albumKey = 'album-key-1';
            const album: AlbumModel = new AlbumModel(albumData, translatorServiceMock.object, applicationPathsMock.object);
            const component: AlbumBrowserComponent = createComponent();
            component.albumsPersister = albumsPersisterMock.object;
            component.albums = [album];

            const tracks: TrackModels = new TrackModels();
            trackServiceMock.setup((x) => x.getTracksForAlbums(['album-key-1'])).returns(() => tracks);

            // Act
            await component.shuffleAllAsync();

            // Assert
            playbackServiceMock.verify((x) => x.forceShuffled(), Times.once());
            playbackServiceMock.verify((x) => x.enqueueAndPlayTracksAsync(tracks.tracks), Times.once());
        });
    });

    describe('lyrics background', () => {
        it('should show the cover only when there is an image and it is not disabled', () => {
            const component: AlbumBrowserComponent = createComponent();
            component.selectedViewType = AlbumBrowserViewType.Lyrics;
            expect(component.showCoverBackground).toBe(false);

            component.coverImageUrl = 'file:///cover.jpg';
            expect(component.showCoverBackground).toBe(false);

            component.currentLyrics = LyricsModel.plain(undefined, '', LyricsSourceType.embedded, 'Hello world');
            expect(component.showCoverBackground).toBe(true);

            component.setLyricsBackgroundType('coverless');
            expect(component.showCoverBackground).toBe(false);
        });

        it('should blur the cover by the configured amount', () => {
            const component: AlbumBrowserComponent = createComponent();

            component.setLyricsBackgroundType('blurred');
            component.onBlurAmountChange(75);
            expect(component.coverBackgroundFilter).toBe('blur(30px) brightness(0.45)');

            component.setLyricsBackgroundType('cover');
            expect(component.coverBackgroundFilter).toBe('brightness(0.5)');
        });
    });

    describe('lyrics pane while changing tracks', () => {
        const lyrics = (text: string): LyricsModel => LyricsModel.plain(undefined, '', LyricsSourceType.embedded, text);

        async function changeTrackAsync(newLyricsText: string, oldLyricsText: string = 'Old words'): Promise<boolean[]> {
            const component: AlbumBrowserComponent = createComponent();
            component.selectedViewType = AlbumBrowserViewType.Smart;
            component.currentLyrics = lyrics(oldLyricsText);

            let resolve: (value: LyricsModel) => void = () => {};
            lyricsServiceMock.reset();
            lyricsServiceMock.setup((x) => x.getLyricsAsync(It.isAny())).returns(() => new Promise<LyricsModel>((r) => (resolve = r)));

            const loading: Promise<void> = component.loadLyricsForCurrentTrackAsync({ path: 'next.mp3' } as TrackModel);
            const visibleWhileLoading: boolean = component.isLyricsViewVisible;
            resolve(lyrics(newLyricsText));
            await loading;

            return [visibleWhileLoading, component.isLyricsViewVisible];
        }

        it('should stay open when the next track has lyrics', async () => {
            expect(await changeTrackAsync('New words')).toEqual([true, true]);
        });

        it('should close only after finding that the next track has no lyrics', async () => {
            expect(await changeTrackAsync('')).toEqual([true, false]);
        });

        it('should open the pane for a track with lyrics', async () => {
            expect(await changeTrackAsync('New words', '')).toEqual([false, true]);
        });
    });

    describe('applyViewType', () => {
        it('should switch to lyrics and smart views and persist setting', () => {
            const component: AlbumBrowserComponent = createComponent();

            component.applyViewType(AlbumBrowserViewType.Lyrics);

            expect(component.selectedViewType).toBe(AlbumBrowserViewType.Lyrics);
            expect(component.isAlbumsViewVisible).toBe(false);
            expect(component.isLyricsViewVisible).toBe(true);
            expect(settingsMock.albumBrowserViewType).toBe(AlbumBrowserViewType.Lyrics);

            component.applyViewType(AlbumBrowserViewType.Smart);

            expect(component.selectedViewType).toBe(AlbumBrowserViewType.Smart);
            expect(component.isAlbumsViewVisible).toBe(true);
            // No lyrics loaded yet -> Smart mode shows Albums full-height without lyrics pane
            expect(component.isLyricsViewVisible).toBe(false);
            expect(settingsMock.albumBrowserViewType).toBe(AlbumBrowserViewType.Smart);

            // Once lyrics exist -> Smart mode shows split view (Albums + Lyrics)
            component.currentLyrics = LyricsModel.plain(undefined, '', LyricsSourceType.embedded, 'Hello world');
            expect(component.isAlbumsViewVisible).toBe(true);
            expect(component.isLyricsViewVisible).toBe(true);
        });

        it('should default to smart view and restore persisted view types on init', () => {
            const defaultComponent: AlbumBrowserComponent = createComponent();
            defaultComponent.ngOnInit();

            expect(defaultComponent.selectedViewType).toBe(AlbumBrowserViewType.Smart);
            expect(defaultComponent.isAlbumsViewVisible).toBe(true);
            expect(defaultComponent.isLyricsViewVisible).toBe(false);
            defaultComponent.ngOnDestroy();

            settingsMock.albumBrowserViewType = AlbumBrowserViewType.Albums;
            const albumsComponent: AlbumBrowserComponent = createComponent();
            albumsComponent.ngOnInit();

            expect(albumsComponent.selectedViewType).toBe(AlbumBrowserViewType.Albums);
            albumsComponent.ngOnDestroy();
        });

        it('should hide and show the lyrics in the smart view', () => {
            const component = createComponent();
            component.currentLyrics = LyricsModel.plain(undefined, '', LyricsSourceType.embedded, 'Hello world');
            settingsMock.albumBrowserShowLyrics = true;

            component.toggleLyrics();

            expect(settingsMock.albumBrowserShowLyrics).toBe(false);
            expect(component.isLyricsViewVisible).toBe(false);
            expect(component.canToggleLyrics).toBe(true);

            component.toggleLyrics();

            expect(component.isLyricsViewVisible).toBe(true);
        });

        it('should ignore stale lyrics responses when tracks change rapidly', async () => {
            let resolveFirst!: (value: LyricsModel) => void;
            const firstPromise = new Promise<LyricsModel>((resolve) => {
                resolveFirst = resolve;
            });

            const track1 = { path: 'track1.mp3' } as any;
            const track2 = { path: 'track2.mp3' } as any;
            const lyrics1 = LyricsModel.plain(track1, '', LyricsSourceType.online, 'Track 1 lyrics');
            const lyrics2 = LyricsModel.plain(track2, '', LyricsSourceType.embedded, 'Track 2 lyrics');

            lyricsServiceMock.setup((x) => x.getLyricsAsync(track1)).returns(() => firstPromise);
            lyricsServiceMock.setup((x) => x.getLyricsAsync(track2)).returns(() => Promise.resolve(lyrics2));

            const component: AlbumBrowserComponent = createComponent();
            const load1 = component.loadLyricsForCurrentTrackAsync(track1);
            const load2 = component.loadLyricsForCurrentTrackAsync(track2);

            await load2;
            expect(component.currentLyrics).toBe(lyrics2);

            resolveFirst(lyrics1);
            await load1;
            expect(component.currentLyrics).toBe(lyrics2);
        });
    });
});
