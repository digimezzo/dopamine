import { RadioTitle } from '../../../../services/radio/radio-title';
import { PlaybackCoordinator } from '../../../../services/playback/playback-coordinator';
import { IMock, Mock, Times } from 'typemoq';
import { NowPlayingLyricsComponent } from './now-playing-lyrics.component';
import { Observable, Subject } from 'rxjs';
import { AppearanceServiceBase } from '../../../../services/appearance/appearance.service.base';
import { LyricsServiceBase } from '../../../../services/lyrics/lyrics.service.base';
import { PlaybackInformation } from '../../../../services/playback-information/playback-information';
import { MockCreator } from '../../../../testing/mock-creator';
import { TrackModel } from '../../../../services/track/track-model';
import { LyricsModel } from '../../../../services/lyrics/lyrics-model';
import { LyricsSourceType } from '../../../../common/api/lyrics/lyrics-source-type';
import { PlaybackInformationService } from '../../../../services/playback-information/playback-information.service';
import { SettingsBase } from '../../../../common/settings/settings.base';
import { ApplicationBase } from '../../../../common/io/application.base';
import { WindowSize } from '../../../../common/io/window-size';

describe('NowPlayingLyricsComponent', () => {
    let appearanceServiceMock: IMock<AppearanceServiceBase>;
    let playbackInformationServiceMock: IMock<PlaybackInformationService>;
    let lyricsServiceMock: IMock<LyricsServiceBase>;
    let applicationMock: IMock<ApplicationBase>;
    let settingsMock: IMock<SettingsBase>;

    let playbackInformationService_playingNextTrack_Mock: Subject<PlaybackInformation>;
    let playbackInformationService_playingPreviousTrack_Mock: Subject<PlaybackInformation>;
    let playbackInformationService_playingNoTrack_Mock: Subject<PlaybackInformation>;

    const flushPromises = () => new Promise(process.nextTick);

    let playbackCoordinatorMock: IMock<PlaybackCoordinator>;

    beforeEach(() => {
        playbackCoordinatorMock = Mock.ofType<PlaybackCoordinator>();
        playbackCoordinatorMock.setup((x) => x.activeSource).returns(() => 'tracks');
        playbackCoordinatorMock.setup((x) => x.radioTitleChanged$).returns(() => new Subject<void>());
        appearanceServiceMock = Mock.ofType<AppearanceServiceBase>();
        playbackInformationServiceMock = Mock.ofType<PlaybackInformationService>();
        lyricsServiceMock = Mock.ofType<LyricsServiceBase>();
        applicationMock = Mock.ofType<ApplicationBase>();
        applicationMock.setup((x) => x.getWindowSize()).returns(() => new WindowSize(1000, 800));
        settingsMock = Mock.ofType<SettingsBase>();

        playbackInformationService_playingNextTrack_Mock = new Subject();
        playbackInformationService_playingPreviousTrack_Mock = new Subject();
        playbackInformationService_playingNoTrack_Mock = new Subject();

        const playbackInformationService_playingNextTrack_Mock$: Observable<PlaybackInformation> =
            playbackInformationService_playingNextTrack_Mock.asObservable();
        const playbackInformationService_playingPreviousTrack_Mock$: Observable<PlaybackInformation> =
            playbackInformationService_playingPreviousTrack_Mock.asObservable();
        const playbackInformationService_playingNoTrack_Mock$: Observable<PlaybackInformation> =
            playbackInformationService_playingNoTrack_Mock.asObservable();

        playbackInformationServiceMock.setup((x) => x.playingNextTrack$).returns(() => playbackInformationService_playingNextTrack_Mock$);
        playbackInformationServiceMock
            .setup((x) => x.playingPreviousTrack$)
            .returns(() => playbackInformationService_playingPreviousTrack_Mock$);
        playbackInformationServiceMock.setup((x) => x.playingNoTrack$).returns(() => playbackInformationService_playingNoTrack_Mock$);
    });

    function createComponent(): NowPlayingLyricsComponent {
        return new NowPlayingLyricsComponent(
            appearanceServiceMock.object,
            playbackInformationServiceMock.object,
            lyricsServiceMock.object,
            applicationMock.object,
            settingsMock.object,
            playbackCoordinatorMock.object,
        );
    }

    describe('constructor', () => {
        it('should create', () => {
            // Arrange, Act
            const component: NowPlayingLyricsComponent = createComponent();

            // Assert
            expect(component).toBeDefined();
        });

        it('should define lyricsSourceTypeEnum', () => {
            // Arrange

            // Act
            const component: NowPlayingLyricsComponent = createComponent();

            // Assert
            expect(component.lyricsSourceTypeEnum).toBeDefined();
        });
    });

    describe('largeFontSize', () => {
        it('should be selected font size times 1.7', () => {
            // Arrange, Act
            appearanceServiceMock.setup((x) => x.selectedFontSize).returns(() => 13);
            const component: NowPlayingLyricsComponent = createComponent();

            // Assert
            expect(component.largeFontSize).toBeCloseTo(22.1, 1);
        });
    });

    describe('smallFontSize', () => {
        it('should be selected font size', () => {
            // Arrange, Act
            appearanceServiceMock.setup((x) => x.selectedFontSize).returns(() => 13);
            const component: NowPlayingLyricsComponent = createComponent();

            // Assert
            expect(component.smallFontSize).toEqual(13);
        });
    });

    describe('ngOnInit', () => {
        it('should set undefined lyrics if PlaybackService has no current track', async () => {
            // Arrange

            const playbackInformation: PlaybackInformation = new PlaybackInformation(undefined, '');
            playbackInformationServiceMock
                .setup((x) => x.getCurrentPlaybackInformationAsync())
                .returns(() => Promise.resolve(playbackInformation));
            const component: NowPlayingLyricsComponent = createComponent();

            // Act
            await component.ngOnInit();

            // Assert
            expect(component.lyrics).toBeUndefined();
        });

        it('should set defined lyrics if PlaybackService has a current track', async () => {
            // Arrange
            const trackModel: TrackModel = MockCreator.createTrackModel('path1', 'title', ';artist1;');
            const playbackInformation: PlaybackInformation = new PlaybackInformation(trackModel, 'imageUrl');
            playbackInformationServiceMock
                .setup((x) => x.getCurrentPlaybackInformationAsync())
                .returns(() => Promise.resolve(playbackInformation));
            const lyricsModelMock: LyricsModel = LyricsModel.plain(trackModel, 'online source', LyricsSourceType.online, 'online text');
            lyricsServiceMock.setup((x) => x.getLyricsAsync(trackModel)).returns(() => Promise.resolve(lyricsModelMock));
            const component: NowPlayingLyricsComponent = createComponent();

            // Act
            await component.ngOnInit();

            // Assert
            expect(component.lyrics!.sourceName).toEqual('online source');
            expect(component.lyrics!.sourceType).toEqual(LyricsSourceType.online);
            expect(component.lyrics!.plainText).toEqual('online text');
        });
    });

    describe('lyrics', () => {
        it('should return undefined if no playback is started', () => {
            // Arrange
            const component: NowPlayingLyricsComponent = createComponent();

            // Act, Assert
            expect(component.lyrics).toBeUndefined();
        });

        it('should return lyrics if playing next track', async () => {
            // Arrange
            const trackModel: TrackModel = MockCreator.createTrackModel('path1', 'title', ';artist1;');
            const lyricsModelMock: LyricsModel = LyricsModel.plain(trackModel, 'online source', LyricsSourceType.online, 'online text');
            lyricsServiceMock.setup((x) => x.getLyricsAsync(trackModel)).returns(() => Promise.resolve(lyricsModelMock));

            const emptyCurrentPlaybackInformation: PlaybackInformation = new PlaybackInformation(undefined, '');
            playbackInformationServiceMock
                .setup((x) => x.getCurrentPlaybackInformationAsync())
                .returns(() => Promise.resolve(emptyCurrentPlaybackInformation));

            const component: NowPlayingLyricsComponent = createComponent();
            await component.ngOnInit();

            const playbackInformation: PlaybackInformation = new PlaybackInformation(trackModel, 'imageUrl');
            playbackInformationService_playingNextTrack_Mock.next(playbackInformation);
            await flushPromises();

            // Act
            const lyrics: LyricsModel | undefined = component.lyrics;

            // Assert
            expect(lyrics!.sourceName).toEqual('online source');
            expect(lyrics!.sourceType).toEqual(LyricsSourceType.online);
            expect(lyrics!.plainText).toEqual('online text');
        });

        it('should return lyrics if playing previous track', async () => {
            // Arrange
            const trackModel: TrackModel = MockCreator.createTrackModel('path1', 'title', ';artist1;');
            const lyricsModelMock: LyricsModel = LyricsModel.plain(trackModel, 'online source', LyricsSourceType.online, 'online text');
            lyricsServiceMock.setup((x) => x.getLyricsAsync(trackModel)).returns(() => Promise.resolve(lyricsModelMock));

            const emptyCurrentPlaybackInformation: PlaybackInformation = new PlaybackInformation(undefined, '');
            playbackInformationServiceMock
                .setup((x) => x.getCurrentPlaybackInformationAsync())
                .returns(() => Promise.resolve(emptyCurrentPlaybackInformation));

            const component: NowPlayingLyricsComponent = createComponent();
            await component.ngOnInit();

            const playbackInformation: PlaybackInformation = new PlaybackInformation(trackModel, 'imageUrl');
            playbackInformationService_playingPreviousTrack_Mock.next(playbackInformation);
            await flushPromises();

            // Act
            const lyrics: LyricsModel | undefined = component.lyrics;

            // Assert
            expect(lyrics!.sourceName).toEqual('online source');
            expect(lyrics!.sourceType).toEqual(LyricsSourceType.online);
            expect(lyrics!.plainText).toEqual('online text');
        });

        it('should return undefined lyrics if playing no track', async () => {
            // Arrange
            const trackModel: TrackModel = MockCreator.createTrackModel('path1', 'title', ';artist1;');
            const emptyCurrentPlaybackInformation: PlaybackInformation = new PlaybackInformation(undefined, '');
            playbackInformationServiceMock
                .setup((x) => x.getCurrentPlaybackInformationAsync())
                .returns(() => Promise.resolve(emptyCurrentPlaybackInformation));

            const component: NowPlayingLyricsComponent = createComponent();
            await component.ngOnInit();

            const playbackInformation: PlaybackInformation = new PlaybackInformation(undefined, '');
            playbackInformationService_playingNoTrack_Mock.next(playbackInformation);
            await flushPromises();

            // Act
            const lyrics: LyricsModel | undefined = component.lyrics;

            // Assert
            expect(lyrics).toBeUndefined();
        });
    });

    describe('hasLyrics', () => {
        it('should return true if there are lyrics and the lyrics text is not empty', async () => {
            // Arrange
            const trackModel: TrackModel = MockCreator.createTrackModel('path1', 'title', ';artist1;');
            const lyricsModelMock: LyricsModel = LyricsModel.plain(trackModel, 'online source', LyricsSourceType.online, 'online text');
            lyricsServiceMock.setup((x) => x.getLyricsAsync(trackModel)).returns(() => Promise.resolve(lyricsModelMock));

            const emptyCurrentPlaybackInformation: PlaybackInformation = new PlaybackInformation(undefined, '');
            playbackInformationServiceMock
                .setup((x) => x.getCurrentPlaybackInformationAsync())
                .returns(() => Promise.resolve(emptyCurrentPlaybackInformation));

            const component: NowPlayingLyricsComponent = createComponent();
            await component.ngOnInit();

            const playbackInformation: PlaybackInformation = new PlaybackInformation(trackModel, 'imageUrl');
            playbackInformationService_playingNextTrack_Mock.next(playbackInformation);
            await flushPromises();

            // Act, Assert
            expect(component.hasLyrics).toBeTruthy();
        });

        it('should return false if there are lyrics but the lyrics text is empty', async () => {
            // Arrange
            const trackModel: TrackModel = MockCreator.createTrackModel('path1', 'title', ';artist1;');
            const lyricsModelMock: LyricsModel = LyricsModel.plain(trackModel, 'online source', LyricsSourceType.online, '');
            lyricsServiceMock.setup((x) => x.getLyricsAsync(trackModel)).returns(() => Promise.resolve(lyricsModelMock));

            const emptyCurrentPlaybackInformation: PlaybackInformation = new PlaybackInformation(undefined, '');
            playbackInformationServiceMock
                .setup((x) => x.getCurrentPlaybackInformationAsync())
                .returns(() => Promise.resolve(emptyCurrentPlaybackInformation));

            const component: NowPlayingLyricsComponent = createComponent();
            await component.ngOnInit();

            const playbackInformation: PlaybackInformation = new PlaybackInformation(trackModel, 'imageUrl');
            playbackInformationService_playingNextTrack_Mock.next(playbackInformation);
            await flushPromises();

            // Act, Assert
            expect(component.hasLyrics).toBeFalsy();
        });

        it('should return false if there are no lyrics', async () => {
            // Arrange
            const emptyCurrentPlaybackInformation: PlaybackInformation = new PlaybackInformation(undefined, '');
            playbackInformationServiceMock
                .setup((x) => x.getCurrentPlaybackInformationAsync())
                .returns(() => Promise.resolve(emptyCurrentPlaybackInformation));

            const component: NowPlayingLyricsComponent = createComponent();
            await component.ngOnInit();

            // Act, Assert
            expect(component.hasLyrics).toBeFalsy();
        });
    });

    it('should show the lyrics of the radio song', async () => {
        const lyrics = LyricsModel.plain(undefined, 'LRCLIB', LyricsSourceType.online, 'Words');
        playbackCoordinatorMock.reset();
        playbackCoordinatorMock.setup((x) => x.activeSource).returns(() => 'radio');
        playbackCoordinatorMock.setup((x) => x.radioTitle).returns(() => new RadioTitle('Artist - Song'));
        playbackCoordinatorMock.setup((x) => x.radioTitleChanged$).returns(() => new Subject<void>());
        lyricsServiceMock.setup((x) => x.getRadioLyricsAsync('Artist', 'Song')).returns(() => Promise.resolve(lyrics));
        const component: NowPlayingLyricsComponent = createComponent();

        await component.ngOnInit();

        expect(component.lyrics).toBe(lyrics);
    });
});
