import { Subject as LoveSubject } from 'rxjs';
import { Observable, Subject, Subscription } from 'rxjs';
import { ExpectedCallType, IMock, It, Mock, Times } from 'typemoq';
import { DateTime } from '../../common/date-time';
import { Logger } from '../../common/logger';
import { MathExtensions } from '../../common/math-extensions';
import { Track } from '../../data/entities/track';
import { AlbumModel } from '../album/album-model';
import { ArtistModel } from '../artist/artist-model';
import { ArtistType } from '../artist/artist-type';
import { GenreModel } from '../genre/genre-model';
import { TrackModel } from '../track/track-model';
import { TrackModels } from '../track/track-models';
import { LoopMode } from './loop-mode';
import { PlaybackStarted } from './playback-started';
import { PlaybackService } from './playback.service';
import { Queue } from './queue';
import { Shuffler } from '../../common/shuffler';
import { TrackServiceBase } from '../track/track.service.base';
import { PlaylistServiceBase } from '../playlist/playlist.service.base';
import { TranslatorServiceBase } from '../translator/translator.service.base';
import { AlbumData } from '../../data/entities/album-data';
import { NotificationServiceBase } from '../notification/notification.service.base';
import { ApplicationPaths } from '../../common/application/application-paths';
import { TrackSorter } from '../../common/sorting/track-sorter';
import { SettingsMock } from '../../testing/settings-mock';
import { QueuePersister } from './queue-persister';
import { QueueRestoreInfo } from './queue-restore-info';
import { AudioPlayerFactory } from './audio-player/audio-player.factory';
import { IAudioPlayer } from './audio-player/i-audio-player';
import { MediaSessionService } from '../media-session/media-session.service';
import { PlaybackProgress } from './playback-progress';
import { DialogServiceBase } from '../dialog/dialog.service.base';
import { AudioOutputDeviceService } from '../audio-output-device/audio-output-device.service';

describe('PlaybackService', () => {
    const metadataServiceMock: any = { loveSaved$: new LoveSubject() };
    let audioPlayerFactoryMock: IMock<AudioPlayerFactory>;
    let audioPlayerMock: IMock<IAudioPlayer>;
    let trackServiceMock: IMock<TrackServiceBase>;
    let playlistServiceMock: IMock<PlaylistServiceBase>;
    let notificationServiceMock: IMock<NotificationServiceBase>;
    let dialogServiceMock: IMock<DialogServiceBase>;
    let mediaSessionServiceMock: IMock<MediaSessionService>;
    let audioOutputDeviceServiceMock: IMock<AudioOutputDeviceService>;
    let queuePersisterMock: IMock<QueuePersister>;
    let trackSorterMock: IMock<TrackSorter>;
    let loggerMock: IMock<Logger>;
    let queueMock: IMock<Queue>;
    let mathExtensionsMock: IMock<MathExtensions>;
    let settingsStub: any;
    let playbackFinished: Subject<void>;
    let playbackFailed: Subject<string>;
    let playingPreloadedTrack: Subject<TrackModel>;
    let playEvent: Subject<void>;
    let pauseEvent: Subject<void>;
    let previousTrackEvent: Subject<void>;
    let nextTrackEvent: Subject<void>;
    let usedDeviceRemoved: Subject<void>;
    let subscription: Subscription;
    let dateTimeMock: IMock<DateTime>;
    let translatorServiceMock: IMock<TranslatorServiceBase>;
    let settingsMock: any;

    let applicationPathsMock: IMock<ApplicationPaths>;

    const albumData1: AlbumData = new AlbumData();
    albumData1.albumKey = 'albumKey1';

    let album1: AlbumModel;

    let track1: Track;
    let track2: Track;
    let track3: Track;
    let track4: Track;

    let trackModel1: TrackModel;
    let trackModel2: TrackModel;
    let trackModel3: TrackModel;
    let trackModel4: TrackModel;

    let trackModels: TrackModel[];
    let orderedTrackModels: TrackModel[];

    let tracks: TrackModels;

    beforeEach(() => {
        audioPlayerFactoryMock = Mock.ofType<AudioPlayerFactory>();
        audioPlayerMock = Mock.ofType<IAudioPlayer>();
        trackServiceMock = Mock.ofType<TrackServiceBase>();
        playlistServiceMock = Mock.ofType<PlaylistServiceBase>();
        notificationServiceMock = Mock.ofType<NotificationServiceBase>();
        dialogServiceMock = Mock.ofType<DialogServiceBase>();
        mediaSessionServiceMock = Mock.ofType<MediaSessionService>();
        audioOutputDeviceServiceMock = Mock.ofType<AudioOutputDeviceService>();
        dateTimeMock = Mock.ofType<DateTime>();
        translatorServiceMock = Mock.ofType<TranslatorServiceBase>();
        queuePersisterMock = Mock.ofType<QueuePersister>();
        trackSorterMock = Mock.ofType<TrackSorter>();
        loggerMock = Mock.ofType<Logger>();
        queueMock = Mock.ofType<Queue>();
        mathExtensionsMock = Mock.ofType<MathExtensions>();
        settingsMock = new SettingsMock();
        applicationPathsMock = Mock.ofType<ApplicationPaths>();

        audioPlayerFactoryMock.setup((x) => x.create()).returns(() => audioPlayerMock.object);

        settingsStub = { volume: 0.6 };
        playbackFinished = new Subject();
        playingPreloadedTrack = new Subject();
        playbackFailed = new Subject();
        playEvent = new Subject();
        pauseEvent = new Subject();
        previousTrackEvent = new Subject();
        nextTrackEvent = new Subject();
        usedDeviceRemoved = new Subject();

        const playbackFinished$: Observable<void> = playbackFinished.asObservable();
        audioPlayerMock.setup((x) => x.playbackFinished$).returns(() => playbackFinished$);
        const playingPreloadedTrack$: Observable<TrackModel> = playingPreloadedTrack.asObservable();
        audioPlayerMock.setup((x) => x.playingPreloadedTrack$).returns(() => playingPreloadedTrack$);
        const playbackFailed$: Observable<string> = playbackFailed.asObservable();
        audioPlayerMock.setup((x) => x.playbackFailed$).returns(() => playbackFailed$);
        audioPlayerMock.setup((x) => x.isPaused).returns(() => false);

        const playEvent$: Observable<void> = playEvent.asObservable();
        mediaSessionServiceMock.setup((x) => x.playEvent$).returns(() => playEvent$);
        const pauseEvent$: Observable<void> = pauseEvent.asObservable();
        mediaSessionServiceMock.setup((x) => x.pauseEvent$).returns(() => pauseEvent$);
        const previousTrackEvent$: Observable<void> = previousTrackEvent.asObservable();
        mediaSessionServiceMock.setup((x) => x.previousTrackEvent$).returns(() => previousTrackEvent$);
        const nextTrackEvent$: Observable<void> = nextTrackEvent.asObservable();
        mediaSessionServiceMock.setup((x) => x.nextTrackEvent$).returns(() => nextTrackEvent$);
        const usedDeviceRemoved$: Observable<void> = usedDeviceRemoved.asObservable();
        audioOutputDeviceServiceMock.setup((x) => x.usedDeviceRemoved$).returns(() => usedDeviceRemoved$);

        subscription = new Subscription();

        album1 = new AlbumModel(albumData1, translatorServiceMock.object, applicationPathsMock.object);

        track1 = new Track('Path 1');
        track1.trackTitle = 'Title 1';
        track1.albumArtists = ';Album artist 1;';
        track1.albumTitle = 'Album title 1';
        track1.trackNumber = 1;
        track1.discNumber = 1;

        track2 = new Track('Path 2');
        track2.trackTitle = 'Title 2';
        track2.albumArtists = ';Album artist 1;';
        track2.albumTitle = 'Album title 1';
        track2.trackNumber = 1;
        track2.discNumber = 2;

        track3 = new Track('Path 3');
        track3.trackTitle = 'Title 3';
        track3.albumArtists = ';Album artist 2;';
        track3.albumTitle = 'Album title 2';
        track3.trackNumber = 1;
        track3.discNumber = 1;

        track4 = new Track('Path 4');
        track4.trackTitle = 'Title 4';
        track4.albumArtists = ';Album artist 2;';
        track4.albumTitle = 'Album title 2';
        track4.trackNumber = 2;
        track4.discNumber = 1;

        trackModel1 = new TrackModel(track1, dateTimeMock.object, translatorServiceMock.object, settingsMock);
        trackModel2 = new TrackModel(track2, dateTimeMock.object, translatorServiceMock.object, settingsMock);
        trackModel3 = new TrackModel(track3, dateTimeMock.object, translatorServiceMock.object, settingsMock);
        trackModel4 = new TrackModel(track4, dateTimeMock.object, translatorServiceMock.object, settingsMock);

        trackModels = [trackModel1, trackModel2, trackModel3, trackModel4];
        orderedTrackModels = [trackModel2, trackModel1, trackModel3, trackModel4];

        tracks = new TrackModels();
        tracks.addTrack(trackModel1);
        tracks.addTrack(trackModel2);
        tracks.addTrack(trackModel3);
        tracks.addTrack(trackModel4);

        trackServiceMock.setup((x) => x.getTracksForAlbums([album1.albumKey])).returns(() => tracks);
        trackServiceMock.setup((x) => x.getTracksForArtists(It.isAny(), It.isAny())).returns(() => tracks);
        trackServiceMock.setup((x) => x.getTracksForGenres(It.isAny())).returns(() => tracks);
        trackSorterMock.setup((x) => x.sortByAlbum(tracks.tracks)).returns(() => orderedTrackModels);
    });

    afterEach(() => {
        subscription.unsubscribe();
    });

    function createArtistModel(artistName: string): ArtistModel {
        return new ArtistModel(artistName, 'artist-artworkId', translatorServiceMock.object, applicationPathsMock.object);
    }

    function createService(): PlaybackService {
        return new PlaybackService(
            audioPlayerFactoryMock.object,
            trackServiceMock.object,
            playlistServiceMock.object,
            notificationServiceMock.object,
            dialogServiceMock.object,
            mediaSessionServiceMock.object,
            audioOutputDeviceServiceMock.object,
            metadataServiceMock,
            queuePersisterMock.object,
            trackSorterMock.object,
            queueMock.object,
            mathExtensionsMock.object,
            settingsStub,
            loggerMock.object,
        );
    }

    describe('media session timeline', () => {
        let position: number;

        beforeEach(() => {
            jest.useFakeTimers();
            position = 0;
            audioPlayerMock.setup((x) => x.totalSeconds).returns(() => 240);
            audioPlayerMock.setup((x) => x.progressSeconds).returns(() => position);
            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
        });

        afterEach(() => {
            jest.clearAllTimers();
            jest.useRealTimers();
        });

        it('should publish the initial position and ongoing progress', async () => {
            const service = createService();
            await service.enqueueAndPlayTracksAsync([trackModel1]);
            mediaSessionServiceMock.verify((x) => x.updatePlaybackState(240, 0, 1, true), Times.once());

            position = 0.5;
            jest.advanceTimersByTime(500);
            mediaSessionServiceMock.verify((x) => x.updatePlaybackState(240, 0.5, 1, true), Times.once());
        });

        it('should publish pause and resume immediately', async () => {
            const service = createService();
            await service.enqueueAndPlayTracksAsync([trackModel1]);
            position = 42;
            service.pause();
            mediaSessionServiceMock.verify((x) => x.updatePlaybackState(240, 42, 1, false), Times.once());

            jest.advanceTimersByTime(500);
            mediaSessionServiceMock.verify((x) => x.updatePlaybackState(240, 42, 1, false), Times.once());

            await service.resumeAsync();
            mediaSessionServiceMock.verify((x) => x.updatePlaybackState(240, 42, 1, true), Times.once());
        });

        it('should publish a seek immediately even while paused', async () => {
            const service = createService();
            await service.enqueueAndPlayTracksAsync([trackModel1]);
            service.pause();
            audioPlayerMock
                .setup((x) => x.skipToSecondsAsync(120))
                .returns(() => {
                    position = 120;
                    return Promise.resolve();
                });

            await service.skipByFractionOfTotalSecondsAsync(0.5);
            mediaSessionServiceMock.verify((x) => x.updatePlaybackState(240, 120, 1, false), Times.once());
        });

        it('should publish playback speed changes immediately', async () => {
            const service = createService();
            await service.enqueueAndPlayTracksAsync([trackModel1]);
            position = 42;
            service.playbackSpeed = 1.5;

            mediaSessionServiceMock.verify((x) => x.updatePlaybackState(240, 42, 1.5, true), Times.once());
        });

        it('should clear the session on stop without subsequent timeline updates', async () => {
            const service = createService();
            await service.enqueueAndPlayTracksAsync([trackModel1]);
            service.stopPlayback();
            service.playbackSpeed = 1.5;
            jest.advanceTimersByTime(500);

            mediaSessionServiceMock.verify((x) => x.clearMetadata(), Times.once());
            mediaSessionServiceMock.verify((x) => x.updatePlaybackState(It.isAny(), It.isAny(), It.isAny(), It.isAny()), Times.once());
        });

        it('should reset the published position when starting another track', async () => {
            const service = createService();
            queueMock.setup((x) => x.setTracks([trackModel2], false)).returns(() => [trackModel2]);
            await service.enqueueAndPlayTracksAsync([trackModel1]);
            position = 42;
            jest.advanceTimersByTime(500);
            position = 0;
            await service.enqueueAndPlayTracksStartingFromGivenTrackAsync([trackModel2], trackModel2);

            mediaSessionServiceMock.verify((x) => x.updatePlaybackState(240, 0, 1, true), Times.exactly(2));
        });
    });

    describe('preloading the next track', () => {
        let nextTrack: TrackModel | undefined;
        let service: PlaybackService;

        beforeEach(async () => {
            jest.useFakeTimers();
            nextTrack = trackModel2;
            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            queueMock.setup((x) => x.getNextTrack(It.isAny(), It.isAny())).returns(() => nextTrack);
            service = createService();
            await service.enqueueAndPlayTracksAsync([trackModel1]);
            jest.advanceTimersByTime(2000);
            audioPlayerMock.verify((x) => x.preloadNext(trackModel2), Times.once());
        });

        afterEach(() => {
            jest.clearAllTimers();
            jest.useRealTimers();
        });

        it.each([
            ['toggling shuffle', (): void => service.toggleIsShuffled()],
            ['forcing shuffle', (): void => service.forceShuffled()],
            ['toggling loop mode', (): void => service.toggleLoopMode()],
            ['reordering the queue', (): void => service.reorderQueue(1, 2)],
            ['removing from the queue', (): void => service.removeFromQueue([trackModel2])],
            ['adding to the queue', (): void => void service.addTracksToQueueAsync([trackModel3])],
        ])('should preload another track when the next track changes by %s', (_, action) => {
            nextTrack = trackModel3;
            action();

            audioPlayerMock.verify((x) => x.preloadNext(undefined), Times.once());
            jest.advanceTimersByTime(200);
            audioPlayerMock.verify((x) => x.preloadNext(trackModel3), Times.once());
        });

        it('should forget the preloaded track when there is no next track anymore', () => {
            nextTrack = undefined;
            service.reorderQueue(0, 1);
            jest.advanceTimersByTime(2000);

            audioPlayerMock.verify((x) => x.preloadNext(undefined), Times.once());
            audioPlayerMock.verify((x) => x.preloadNext(It.isAny()), Times.exactly(2));
        });

        it('should keep the preloaded track when the next track stays the same', () => {
            service.reorderQueue(2, 3);
            jest.advanceTimersByTime(2000);

            audioPlayerMock.verify((x) => x.preloadNext(It.isAny()), Times.once());
        });
    });

    describe('constructor', () => {
        it('should create', () => {
            // Arrange, Act
            const service: PlaybackService = createService();

            // Assert
            expect(service).toBeDefined();
        });

        it('should declare currentTrack', () => {
            // Arrange, Act
            const service: PlaybackService = createService();

            // Assert
            expect(service.currentTrack).toBeUndefined();
        });

        it('should define progressChanged$', () => {
            // Arrange, Act
            const service: PlaybackService = createService();

            // Assert
            expect(service.progressChanged$).toBeDefined();
        });

        it('should define progress with progressSeconds as 0 and totalSeconds as 0', () => {
            // Arrange, Act
            const service: PlaybackService = createService();

            // Assert
            expect(service.progress.progressSeconds).toEqual(0);
            expect(service.progress.totalSeconds).toEqual(0);
        });

        it('should define playbackStarted$', () => {
            // Arrange, Act
            const service: PlaybackService = createService();

            // Assert
            expect(service.playbackStarted$).toBeDefined();
        });

        it('should define playbackPaused$', () => {
            // Arrange, Act
            const service: PlaybackService = createService();

            // Assert
            expect(service.playbackPaused$).toBeDefined();
        });

        it('should define playbackResumed$', () => {
            // Arrange, Act
            const service: PlaybackService = createService();

            // Assert
            expect(service.playbackResumed$).toBeDefined();
        });

        it('should define playbackStopped$', () => {
            // Arrange, Act
            const service: PlaybackService = createService();

            // Assert
            expect(service.playbackStopped$).toBeDefined();
        });

        it('should define playbackSkipped$', () => {
            // Arrange, Act
            const service: PlaybackService = createService();

            // Assert
            expect(service.playbackSkipped$).toBeDefined();
        });

        it('should initialize loopMode as LoopMode.None', () => {
            // Arrange, Act
            const service: PlaybackService = createService();

            // Assert
            expect(service.loopMode).toEqual(LoopMode.None);
        });

        it('should initialize isPlaying as false', () => {
            // Arrange, Act
            const service: PlaybackService = createService();

            // Assert
            expect(service.isShuffled).toBeFalsy();
        });

        it('should initialize isShuffled as false', () => {
            // Arrange, Act
            const service: PlaybackService = createService();

            // Assert
            expect(service.isShuffled).toBeFalsy();
        });

        it('should initialize canPause as false', () => {
            // Arrange, Act
            const service: PlaybackService = createService();

            // Assert
            expect(service.canPause).toBeFalsy();
        });

        it('should initialize canResume as true', () => {
            // Arrange, Act
            const service: PlaybackService = createService();

            // Assert
            expect(service.canResume).toBeTruthy();
        });

        it('should apply volume from the settings when not muted', () => {
            // Arrange, Act
            settingsStub.isMuted = false;
            const service: PlaybackService = createService();

            // Assert
            expect(service.volume).toEqual(0.6);
            audioPlayerMock.verify((x) => x.setVolume(0.6, It.isAny()), Times.exactly(1));
        });

        it('should initialize playback speed to 1x without reading settings', () => {
            // Arrange, Act
            const service: PlaybackService = createService();

            // Assert
            expect(service.playbackSpeed).toEqual(1);
            audioPlayerMock.verify((x) => x.setPlaybackRate(1), Times.once());
        });

        it('should save and apply the pitch preservation setting', () => {
            // Arrange
            const service: PlaybackService = createService();

            // Act
            service.preservePitch = true;

            // Assert
            expect(service.preservePitch).toBeTruthy();
            audioPlayerMock.verify((x) => x.setPreservesPitch(true), Times.once());
        });

        it('should clamp and round playback speed to 0.05x steps', () => {
            // Arrange
            const service: PlaybackService = createService();
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);

            // Act
            service.playbackSpeed = 3.001;

            // Assert
            expect(service.playbackSpeed).toEqual(3);
            audioPlayerMock.verify((x) => x.setPlaybackRate(3), Times.once());
        });

        it('should not set playback speed below 0.5x', () => {
            // Arrange
            const service: PlaybackService = createService();
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);

            // Act
            service.playbackSpeed = 0.1;

            // Assert
            expect(service.playbackSpeed).toEqual(0.5);
            audioPlayerMock.verify((x) => x.setPlaybackRate(0.5), Times.once());
        });

        it('should stop playback on playback finished if a next track is not found', async () => {
            // Arrange
            const service: PlaybackService = createService();

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            queueMock.setup((x) => x.getNextTrack(It.isAny(), false)).returns(() => undefined);
            await service.enqueueAndPlayTracksAsync([trackModel1]);
            audioPlayerMock.reset();

            // Act
            playbackFinished.next();

            // Assert
            audioPlayerMock.verify((x) => x.stop(), Times.once());
            expect(service.isPlaying).toBeFalsy();
            expect(service.canResume).toBeTruthy();
            expect(service.canPause).toBeFalsy();
            expect(service.progress.progressSeconds).toEqual(0);
            expect(service.progress.totalSeconds).toEqual(0);
            expect(service.currentTrack).toBeUndefined();
        });

        it('should raise an event that playback is stopped on playback finished if a next track is not found', async () => {
            // Arrange
            const service: PlaybackService = createService();

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            queueMock.setup((x) => x.getNextTrack(It.isAny(), false)).returns(() => undefined);
            await service.enqueueAndPlayTracksAsync([trackModel1]);
            let playbackIsStopped: boolean = false;

            subscription.add(
                service.playbackStopped$.subscribe(() => {
                    playbackIsStopped = true;
                }),
            );

            // Act
            playbackFinished.next();

            // Assert
            expect(playbackIsStopped).toBeTruthy();
        });

        it('should set the current track to undefined before raising a playback stopped event', async () => {
            // Arrange
            const service: PlaybackService = createService();

            queueMock.setup((x) => x.getNextTrack(It.isAny(), false)).returns(() => undefined);
            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);

            await service.enqueueAndPlayTracksAsync(trackModels);
            let currentTrack: TrackModel | undefined;

            subscription.add(
                service.playbackStopped$.subscribe(() => {
                    currentTrack = service.currentTrack;
                }),
            );

            // Act
            playbackFinished.next();

            // Assert
            expect(currentTrack).toBeUndefined();
        });

        it('should play the same track on playback finished if loopMode is One', async () => {
            // Arrange
            const service: PlaybackService = createService();

            while (service.loopMode !== LoopMode.One) {
                service.toggleLoopMode();
            }

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);

            await service.enqueueAndPlayTracksAsync(trackModels);
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);

            // Act
            playbackFinished.next();

            // Assert
            audioPlayerMock.verify((x) => x.playAsync(trackModel1), Times.exactly(1));
        });

        it('should not play the next track on playback finished if found and if loopMode is One', async () => {
            // Arrange
            const service: PlaybackService = createService();

            while (service.loopMode !== LoopMode.One) {
                service.toggleLoopMode();
            }

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            queueMock.setup((x) => x.getNextTrack(It.isObjectWith<TrackModel>({ path: 'Path 1' }), false)).returns(() => trackModel2);

            await service.enqueueAndPlayTracksAsync(trackModels);

            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);

            // Act
            playbackFinished.next();

            // Assert
            audioPlayerMock.verify((x) => x.playAsync(trackModel2), Times.never());
        });

        it('should play the next track on playback finished if found and if loopMode is All', async () => {
            // Arrange
            const service: PlaybackService = createService();

            while (service.loopMode !== LoopMode.All) {
                service.toggleLoopMode();
            }

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            queueMock.setup((x) => x.getNextTrack(It.isObjectWith<TrackModel>({ path: 'Path 1' }), true)).returns(() => trackModel2);

            await service.enqueueAndPlayTracksAsync(trackModels);

            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);

            // Act
            playbackFinished.next();

            // Assert
            audioPlayerMock.verify((x) => x.playAsync(trackModel2), Times.exactly(1));
        });

        it('should play the next track on playback finished if found and if loopMode is None', async () => {
            // Arrange
            const service: PlaybackService = createService();

            while (service.loopMode !== LoopMode.None) {
                service.toggleLoopMode();
            }

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            queueMock.setup((x) => x.getNextTrack(It.isObjectWith<TrackModel>({ path: 'Path 1' }), false)).returns(() => trackModel2);

            await service.enqueueAndPlayTracksAsync(trackModels);

            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);

            // Act
            playbackFinished.next();

            // Assert
            audioPlayerMock.verify((x) => x.playAsync(trackModel2), Times.exactly(1));
        });

        it('should increase play count and date last played for the current track on playback finished', async () => {
            // Arrange
            const service: PlaybackService = createService();

            const trackModelMock: IMock<TrackModel> = Mock.ofType<TrackModel>();
            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModelMock.object);
            await service.enqueueAndPlayTracksAsync([trackModelMock.object]);

            // Act
            playbackFinished.next();

            // Assert
            trackModelMock.verify((x) => x.increasePlayCountAndDateLastPlayed(), Times.once());
        });

        it('should save play count and date last played for the current track on playback finished', async () => {
            // Arrange
            const service: PlaybackService = createService();

            const trackModelMock: IMock<TrackModel> = Mock.ofType<TrackModel>();
            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModelMock.object);
            await service.enqueueAndPlayTracksAsync([trackModelMock.object]);

            // Act
            playbackFinished.next();

            // Assert
            trackServiceMock.verify((x) => x.savePlayCountAndDateLastPlayed(trackModelMock.object), Times.once());
        });

        it('should not restart the queue when an empty track finishes again while it is being stopped', async () => {
            // Arrange
            const service: PlaybackService = createService();
            trackModels = [trackModel1];
            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            queueMock.setup((x) => x.getNextTrack(trackModel1, false)).returns(() => undefined);
            queueMock.setup((x) => x.getNextTrack(undefined, false)).returns(() => trackModel1);
            await service.enqueueAndPlayTracksAsync(trackModels);
            audioPlayerMock.reset();

            // Act
            playbackFinished.next();
            playbackFinished.next();

            // Assert
            audioPlayerMock.verify((x) => x.stop(), Times.once());
            audioPlayerMock.verify((x) => x.playAsync(It.isAny()), Times.never());
            expect(service.isPlaying).toBeFalsy();
        });
    });

    it('toggles repeat one directly and persists the playback setting', () => {
        const service = createService();
        service.toggleRepeatOne();
        expect(service.loopMode).toBe(LoopMode.One);
        expect(settingsStub.playbackControlsLoop).toBe(1);
        service.toggleRepeatOne();
        expect(service.loopMode).toBe(LoopMode.None);
        expect(settingsStub.playbackControlsLoop).toBe(0);
    });

    describe('toggleLoopMode', () => {
        it('should set loopMode to All when loopMode is None', () => {
            // Arrange
            const service: PlaybackService = createService();

            while (service.loopMode !== LoopMode.None) {
                service.toggleLoopMode();
            }

            // Act
            service.toggleLoopMode();

            // Assert
            expect(service.loopMode).toEqual(LoopMode.All);
        });

        it('should set loopMode to One when loopMode is All', () => {
            // Arrange
            const service: PlaybackService = createService();

            while (service.loopMode !== LoopMode.All) {
                service.toggleLoopMode();
            }

            // Act
            service.toggleLoopMode();

            // Assert
            expect(service.loopMode).toEqual(LoopMode.One);
        });

        it('should set loopMode to None when loopMode is One', () => {
            // Arrange
            const service: PlaybackService = createService();

            while (service.loopMode !== LoopMode.One) {
                service.toggleLoopMode();
            }

            // Act
            service.toggleLoopMode();

            // Assert
            expect(service.loopMode).toEqual(LoopMode.None);
        });
    });

    describe('toggleIsShuffled', () => {
        it('should enable shuffle when shuffle is disabled', () => {
            // Arrange
            const service: PlaybackService = createService();

            while (service.isShuffled) {
                service.toggleIsShuffled();
            }

            // Act
            service.toggleIsShuffled();

            // Assert
            expect(service.isShuffled).toBeTruthy();
        });

        it('should shuffle the queue when shuffle is disabled', () => {
            // Arrange
            const service: PlaybackService = createService();

            while (service.isShuffled) {
                service.toggleIsShuffled();
            }

            // Act
            service.toggleIsShuffled();

            // Assert
            queueMock.verify((x) => x.shuffle(), Times.exactly(1));
        });

        it('should not unshuffle the queue when shuffle is disabled', () => {
            // Arrange
            const service: PlaybackService = createService();

            while (service.isShuffled) {
                service.toggleIsShuffled();
            }

            // Act
            service.toggleIsShuffled();

            // Assert
            queueMock.verify((x) => x.unShuffle(), Times.never());
        });

        it('should disable shuffle when shuffle is enabled', () => {
            // Arrange
            const service: PlaybackService = createService();

            while (!service.isShuffled) {
                service.toggleIsShuffled();
            }

            // Act
            service.toggleIsShuffled();

            // Assert
            expect(service.isShuffled).toBeFalsy();
        });

        it('should have shuffled the queue when shuffle is enabled', () => {
            // Arrange
            const service: PlaybackService = createService();

            while (!service.isShuffled) {
                service.toggleIsShuffled();
            }

            // Act
            service.toggleIsShuffled();

            // Assert
            queueMock.verify((x) => x.shuffle(), Times.exactly(1));
        });

        it('should unshuffle the queue when shuffle is enabled', () => {
            // Arrange
            const service: PlaybackService = createService();

            while (!service.isShuffled) {
                service.toggleIsShuffled();
            }

            // Act
            service.toggleIsShuffled();

            // Assert
            queueMock.verify((x) => x.unShuffle(), Times.exactly(1));
        });

        it('should save queue after debounce when toggling shuffle', () => {
            // Arrange
            jest.useFakeTimers();
            settingsStub.rememberPlaybackStateAfterRestart = true;
            const service: PlaybackService = createService();

            // Act
            service.toggleIsShuffled();

            // Assert
            queuePersisterMock.verify((x) => x.save(It.isAny(), It.isAny(), It.isAny()), Times.never());

            jest.runAllTimers();

            queuePersisterMock.verify((x) => x.save(It.isAny(), It.isAny(), It.isAny()), Times.once());
            jest.useRealTimers();
        });
    });

    describe('forceShuffled', () => {
        it('should enable shuffle', () => {
            // Arrange
            const service: PlaybackService = createService();

            while (service.isShuffled) {
                service.toggleIsShuffled();
            }

            // Act
            service.toggleIsShuffled();

            // Assert
            expect(service.isShuffled).toBeTruthy();
        });

        it('should shuffle the queue', () => {
            // Arrange
            const service: PlaybackService = createService();

            while (service.isShuffled) {
                service.toggleIsShuffled();
            }

            // Act
            service.toggleIsShuffled();

            // Assert
            queueMock.verify((x) => x.shuffle(), Times.exactly(1));
        });
    });

    describe('enqueueAndPlayTracks', () => {
        it('should not add tracks to the queue if tracks is empty', async () => {
            // Arrange
            const service: PlaybackService = createService();

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);

            // Act
            await service.enqueueAndPlayTracksAsync([]);

            // Assert
            queueMock.verify((x) => x.setTracks(It.isAny(), It.isAny()), Times.never());
        });

        it('should not start playback if tracks is empty', async () => {
            // Arrange
            const service: PlaybackService = createService();

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);

            // Act
            await service.enqueueAndPlayTracksAsync([]);

            // Assert
            audioPlayerMock.verify((x) => x.playAsync(It.isAny()), Times.never());
            expect(service.isPlaying).toEqual(false);
            expect(service.canPause).toEqual(false);
            expect(service.canResume).toEqual(true);
        });

        it('should add tracks to the queue unshuffled if shuffle is disabled', async () => {
            // Arrange
            const service: PlaybackService = createService();

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);

            // Act
            await service.enqueueAndPlayTracksAsync(trackModels);

            // Assert
            queueMock.verify((x) => x.setTracks(trackModels, false), Times.exactly(1));
        });

        it('should add tracks to the queue shuffled if shuffle is enabled', async () => {
            // Arrange
            const service: PlaybackService = createService();

            service.toggleIsShuffled();
            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);

            // Act
            await service.enqueueAndPlayTracksAsync(trackModels);

            // Assert
            queueMock.verify((x) => x.setTracks(trackModels, true), Times.exactly(1));
        });

        it('should start playback', async () => {
            // Arrange
            const service: PlaybackService = createService();

            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);
            audioPlayerMock.setup((x) => x.stop()).verifiable(Times.once(), ExpectedCallType.InSequence);
            audioPlayerMock.setup((x) => x.playAsync(trackModel1)).verifiable(Times.once(), ExpectedCallType.InSequence);
            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);

            // Act
            await service.enqueueAndPlayTracksAsync(trackModels);

            // Assert
            audioPlayerMock.verifyAll();
            expect(service.currentTrack).toBe(trackModel1);
            expect(service.canPause).toBeTruthy();
            expect(service.canResume).toBeFalsy();
            expect(service.isPlaying).toBeTruthy();
        });

        it('should raise an event that playback has started, containing the current track and if a next track is being played.', async () => {
            // Arrange
            const service: PlaybackService = createService();

            let receivedTrack: TrackModel | undefined;
            let isPlayingPreviousTrack: boolean = true;
            subscription.add(
                service.playbackStarted$.subscribe((playbackStarted: PlaybackStarted) => {
                    receivedTrack = playbackStarted.currentTrack;
                    isPlayingPreviousTrack = playbackStarted.isPlayingPreviousTrack;
                }),
            );

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);

            // Act
            await service.enqueueAndPlayTracksAsync(trackModels);

            // Assert
            expect(receivedTrack).toBe(trackModel1);
            expect(isPlayingPreviousTrack).toBeFalsy();
        });
    });

    describe('enqueueAndPlayTracksStartingFromGivenTrack', () => {
        it('should not add tracks to the queue if tracks is empty', async () => {
            // Arrange
            const service: PlaybackService = createService();

            // Act
            await service.enqueueAndPlayTracksStartingFromGivenTrackAsync([], trackModel1);

            // Assert
            queueMock.verify((x) => x.setTracks(It.isAny(), It.isAny()), Times.never());
        });

        it('should not start playback if tracks is empty', async () => {
            // Arrange
            const service: PlaybackService = createService();

            // Act
            await service.enqueueAndPlayTracksStartingFromGivenTrackAsync([], trackModel1);

            // Assert
            audioPlayerMock.verify((x) => x.playAsync(It.isAny()), Times.never());
            expect(service.isPlaying).toEqual(false);
            expect(service.canPause).toEqual(false);
            expect(service.canResume).toEqual(true);
        });

        it('should add tracks to the queue unshuffled if shuffle is disabled', async () => {
            // Arrange
            queueMock.setup((x) => x.setTracks(trackModels, false)).returns(() => trackModels);
            const service: PlaybackService = createService();

            // Act
            await service.enqueueAndPlayTracksStartingFromGivenTrackAsync(trackModels, trackModel1);

            // Assert
            queueMock.verify((x) => x.setTracks(trackModels, false), Times.exactly(1));
        });

        it('should add tracks to the queue shuffled if shuffle is enabled', async () => {
            // Arrange
            queueMock.setup((x) => x.setTracks(trackModels, true)).returns(() => trackModels);
            const service: PlaybackService = createService();
            service.toggleIsShuffled();

            // Act
            await service.enqueueAndPlayTracksStartingFromGivenTrackAsync(trackModels, trackModel1);

            // Assert
            queueMock.verify((x) => x.setTracks(trackModels, true), Times.exactly(1));
        });

        it('should start playback', async () => {
            // Arrange
            queueMock.setup((x) => x.setTracks(trackModels, false)).returns(() => trackModels);
            const service: PlaybackService = createService();

            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);
            audioPlayerMock.setup((x) => x.stop()).verifiable(Times.once(), ExpectedCallType.InSequence);
            audioPlayerMock.setup((x) => x.playAsync(trackModel1)).verifiable(Times.once(), ExpectedCallType.InSequence);

            // Act
            await service.enqueueAndPlayTracksStartingFromGivenTrackAsync(trackModels, trackModel1);

            // Assert
            audioPlayerMock.verifyAll();
            expect(service.currentTrack).toBe(trackModel1);
            expect(service.canPause).toBeTruthy();
            expect(service.canResume).toBeFalsy();
            expect(service.isPlaying).toBeTruthy();
        });

        it('should raise an event that playback has started, containing the current track and if a next track is being played.', async () => {
            // Arrange
            queueMock.setup((x) => x.setTracks(trackModels, false)).returns(() => trackModels);
            const service: PlaybackService = createService();

            let receivedTrack: TrackModel | undefined;
            let isPlayingPreviousTrack: boolean = true;
            subscription.add(
                service.playbackStarted$.subscribe((playbackStarted: PlaybackStarted) => {
                    receivedTrack = playbackStarted.currentTrack;
                    isPlayingPreviousTrack = playbackStarted.isPlayingPreviousTrack;
                }),
            );

            // Act
            await service.enqueueAndPlayTracksStartingFromGivenTrackAsync(trackModels, trackModel1);

            // Assert
            expect(receivedTrack).toBe(trackModel1);
            expect(isPlayingPreviousTrack).toBeFalsy();
        });
    });

    describe('enqueueAndPlayArtist', () => {
        it('should get tracks for the given artist', async () => {
            // Arrange
            const service: PlaybackService = createService();

            const artistToPlay: ArtistModel = createArtistModel('artist1');
            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);

            // Act
            await service.enqueueAndPlayArtistAsync(artistToPlay, ArtistType.trackArtists);

            // Assert
            trackServiceMock.verify((x) => x.getTracksForArtists([artistToPlay], ArtistType.trackArtists), Times.exactly(1));
        });

        it('should order tracks for the artist byAlbum', async () => {
            // Arrange
            const service: PlaybackService = createService();

            const artistToPlay: ArtistModel = createArtistModel('artist1');
            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);

            // Act
            await service.enqueueAndPlayArtistAsync(artistToPlay, ArtistType.trackArtists);

            // Assert
            trackSorterMock.verify((x) => x.sortByAlbum(tracks.tracks), Times.exactly(1));
        });

        it('should add tracks to the queue ordered by album', async () => {
            // Arrange
            const service: PlaybackService = createService();

            const artistToPlay: ArtistModel = createArtistModel('artist1');
            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);

            // Act
            await service.enqueueAndPlayArtistAsync(artistToPlay, ArtistType.trackArtists);

            // Assert
            queueMock.verify((x) => x.setTracks(orderedTrackModels, It.isAny()), Times.exactly(1));
        });

        it('should start playback', async () => {
            // Arrange
            const service: PlaybackService = createService();

            const artistToPlay: ArtistModel = createArtistModel('artist1');
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);
            audioPlayerMock.setup((x) => x.stop()).verifiable(Times.once(), ExpectedCallType.InSequence);
            audioPlayerMock.setup((x) => x.playAsync(trackModel2)).verifiable(Times.once(), ExpectedCallType.InSequence);
            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel2);

            // Act
            await service.enqueueAndPlayArtistAsync(artistToPlay, ArtistType.trackArtists);

            // Assert
            audioPlayerMock.verifyAll();
            expect(service.currentTrack).toBe(trackModel2);
            expect(service.canPause).toBeTruthy();
            expect(service.canResume).toBeFalsy();
            expect(service.isPlaying).toBeTruthy();
        });

        it('should raise an event that playback has started, containing the current track and if a next track is being played.', async () => {
            // Arrange
            const service: PlaybackService = createService();

            const artistToPlay: ArtistModel = createArtistModel('artist1');
            let receivedTrack: TrackModel | undefined;
            let isPlayingPreviousTrack: boolean = true;
            subscription.add(
                service.playbackStarted$.subscribe((playbackStarted: PlaybackStarted) => {
                    receivedTrack = playbackStarted.currentTrack;
                    isPlayingPreviousTrack = playbackStarted.isPlayingPreviousTrack;
                }),
            );

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel2);

            // Act
            await service.enqueueAndPlayArtistAsync(artistToPlay, ArtistType.trackArtists);

            // Assert
            expect(receivedTrack).toBe(trackModel2);
            expect(isPlayingPreviousTrack).toBeFalsy();
        });
    });

    describe('enqueueAndPlayGenre', () => {
        it('should get tracks for the given genre', async () => {
            // Arrange
            const service: PlaybackService = createService();

            const genreName = 'genre1';
            const genreToPlay: GenreModel = new GenreModel(genreName, translatorServiceMock.object);
            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);

            // Act
            await service.enqueueAndPlayGenreAsync(genreToPlay);

            // Assert
            trackServiceMock.verify((x) => x.getTracksForGenres([genreName]), Times.once());
            translatorServiceMock.verify((x) => x.get(It.isAny()), Times.never());
        });

        it('should get tracks for unknown genre', async () => {
            // Arrange
            const service: PlaybackService = createService();

            const genreName = '';
            const genreToPlay: GenreModel = new GenreModel(genreName, translatorServiceMock.object);
            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);

            // Act
            await service.enqueueAndPlayGenreAsync(genreToPlay);

            // Assert
            trackServiceMock.verify((x) => x.getTracksForGenres([genreName]), Times.once());
            translatorServiceMock.verify((x) => x.get(It.isAny()), Times.never());
        });

        it('should order tracks for the artist byAlbum', async () => {
            // Arrange
            const service: PlaybackService = createService();

            const genreToPlay: GenreModel = new GenreModel('genre1', translatorServiceMock.object);
            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);

            // Act
            await service.enqueueAndPlayGenreAsync(genreToPlay);

            // Assert
            trackSorterMock.verify((x) => x.sortByAlbum(tracks.tracks), Times.exactly(1));
        });

        it('should add tracks to the queue ordered by album', async () => {
            // Arrange
            const service: PlaybackService = createService();

            const genreToPlay: GenreModel = new GenreModel('genre1', translatorServiceMock.object);
            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);

            // Act
            await service.enqueueAndPlayGenreAsync(genreToPlay);

            // Assert
            queueMock.verify((x) => x.setTracks(orderedTrackModels, It.isAny()), Times.exactly(1));
        });

        it('should start playback', async () => {
            // Arrange
            const service: PlaybackService = createService();

            const genreToPlay: GenreModel = new GenreModel('genre1', translatorServiceMock.object);

            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);
            audioPlayerMock.setup((x) => x.stop()).verifiable(Times.once(), ExpectedCallType.InSequence);
            audioPlayerMock.setup((x) => x.playAsync(trackModel2)).verifiable(Times.once(), ExpectedCallType.InSequence);
            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel2);

            // Act
            await service.enqueueAndPlayGenreAsync(genreToPlay);

            // Assert
            audioPlayerMock.verifyAll();
            expect(service.currentTrack).toBe(trackModel2);
            expect(service.canPause).toBeTruthy();
            expect(service.canResume).toBeFalsy();
            expect(service.isPlaying).toBeTruthy();
        });

        it('should raise an event that playback has started, containing the current track and if a next track is being played.', async () => {
            // Arrange
            const service: PlaybackService = createService();

            const genreToPlay: GenreModel = new GenreModel('genre1', translatorServiceMock.object);
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);
            let receivedTrack: TrackModel | undefined;
            let isPlayingPreviousTrack: boolean = true;
            subscription.add(
                service.playbackStarted$.subscribe((playbackStarted: PlaybackStarted) => {
                    receivedTrack = playbackStarted.currentTrack;
                    isPlayingPreviousTrack = playbackStarted.isPlayingPreviousTrack;
                }),
            );

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel2);

            await service.enqueueAndPlayGenreAsync(genreToPlay);

            // Assert
            expect(receivedTrack).toBe(trackModel2);
            expect(isPlayingPreviousTrack).toBeFalsy();
        });
    });

    describe('enqueueAndPlayAlbum', () => {
        it('should get tracks for the given album', async () => {
            // Arrange
            const service: PlaybackService = createService();

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);

            // Act
            await service.enqueueAndPlayAlbumAsync(album1);

            // Assert
            trackServiceMock.verify((x) => x.getTracksForAlbums([album1.albumKey]), Times.exactly(1));
        });

        it('should order tracks for the album byAlbum', async () => {
            // Arrange
            const service: PlaybackService = createService();

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);

            // Act
            await service.enqueueAndPlayAlbumAsync(album1);

            // Assert
            trackSorterMock.verify((x) => x.sortByAlbum(tracks.tracks), Times.exactly(1));
        });

        it('should add tracks to the queue ordered by album', async () => {
            // Arrange
            const service: PlaybackService = createService();

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);

            // Act
            await service.enqueueAndPlayAlbumAsync(album1);

            // Assert
            queueMock.verify((x) => x.setTracks(orderedTrackModels, It.isAny()), Times.exactly(1));
        });

        it('should start playback', async () => {
            // Arrange
            const service: PlaybackService = createService();

            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);
            audioPlayerMock.setup((x) => x.stop()).verifiable(Times.once(), ExpectedCallType.InSequence);
            audioPlayerMock.setup((x) => x.playAsync(trackModel2)).verifiable(Times.once(), ExpectedCallType.InSequence);
            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel2);

            // Act
            await service.enqueueAndPlayAlbumAsync(album1);

            // Assert
            audioPlayerMock.verifyAll();
            expect(service.currentTrack).toBe(trackModel2);
            expect(service.canPause).toBeTruthy();
            expect(service.canResume).toBeFalsy();
            expect(service.isPlaying).toBeTruthy();
        });

        it('should raise an event that playback has started, containing the current track and if a next track is being played.', async () => {
            // Arrange
            const service: PlaybackService = createService();

            let receivedTrack: TrackModel | undefined;
            let isPlayingPreviousTrack: boolean = true;
            subscription.add(
                service.playbackStarted$.subscribe((playbackStarted: PlaybackStarted) => {
                    receivedTrack = playbackStarted.currentTrack;
                    isPlayingPreviousTrack = playbackStarted.isPlayingPreviousTrack;
                }),
            );

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel2);

            // Act
            await service.enqueueAndPlayAlbumAsync(album1);

            // Assert
            expect(receivedTrack).toBe(trackModel2);
            expect(isPlayingPreviousTrack).toBeFalsy();
        });
    });

    describe('enqueueAndPlayPlaylistAsync', () => {
        test.todo('should write tests');
    });

    describe('pause', () => {
        it('should pause playback', async () => {
            // Arrange
            const service: PlaybackService = createService();

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            await service.enqueueAndPlayTracksAsync(trackModels);

            // Act
            service.pause();

            // Assert
            audioPlayerMock.verify((x) => x.pause(), Times.exactly(1));
            expect(service.isPlaying).toBeTruthy();
            expect(service.canPause).toBeFalsy();
            expect(service.canResume).toBeTruthy();
        });

        it('should raise an event that playback is paused.', async () => {
            // Arrange
            const service: PlaybackService = createService();

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            await service.enqueueAndPlayTracksAsync(trackModels);
            let playbackIsPaused: boolean = false;

            subscription.add(
                service.playbackPaused$.subscribe(() => {
                    playbackIsPaused = true;
                }),
            );

            // Act
            service.pause();

            // Assert
            expect(playbackIsPaused).toBeTruthy();
        });
    });

    describe('resume', () => {
        it('should resume playback if playing', async () => {
            // Arrange
            const service: PlaybackService = createService();

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            await service.enqueueAndPlayTracksAsync(trackModels);
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);

            // Act
            await service.resumeAsync();

            // Assert
            audioPlayerMock.verify((x) => x.resumeAsync(), Times.exactly(1));
            expect(service.isPlaying).toBeTruthy();
            expect(service.canPause).toBeTruthy();
            expect(service.canResume).toBeFalsy();
        });

        it('should not resume playback if not playing and the queue is empty', async () => {
            // Arrange
            queueMock.setup((x) => x.getFirstTrack()).returns(() => undefined);
            const service: PlaybackService = createService();

            // Act
            await service.resumeAsync();

            // Assert
            audioPlayerMock.verify((x) => x.resumeAsync(), Times.never());
            expect(service.isPlaying).toBeFalsy();
            expect(service.canPause).toBeFalsy();
            expect(service.canResume).toBeTruthy();
        });

        it('should start playing the first queued track if not playing and the queue is not empty', async () => {
            // Arrange
            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            const service: PlaybackService = createService();

            // Act
            await service.resumeAsync();

            // Assert
            audioPlayerMock.verify((x) => x.playAsync(trackModel1), Times.once());
            expect(service.isPlaying).toBeTruthy();
            expect(service.canPause).toBeTruthy();
            expect(service.canResume).toBeFalsy();
        });

        it('should raise an event that playback is resumed if playing', async () => {
            // Arrange
            const service: PlaybackService = createService();

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            await service.enqueueAndPlayTracksAsync(trackModels);
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);
            let playbackIsResumed: boolean = false;

            subscription.add(
                service.playbackResumed$.subscribe(() => {
                    playbackIsResumed = true;
                }),
            );

            // Act
            await service.resumeAsync();

            // Assert
            expect(playbackIsResumed).toBeTruthy();
        });

        it('should raise an event that playback is resumed if not playing', async () => {
            // Arrange
            const service: PlaybackService = createService();

            let playbackIsResumed: boolean = false;

            subscription.add(
                service.playbackResumed$.subscribe(() => {
                    playbackIsResumed = true;
                }),
            );

            // Act
            await service.resumeAsync();

            // Assert
            expect(playbackIsResumed).toBeFalsy();
        });
    });

    describe('skipByFractionOfTotalSeconds', () => {
        it('should skip to a fraction of the total seconds', async () => {
            // Arrange
            const service: PlaybackService = createService();

            audioPlayerMock.setup((x) => x.totalSeconds).returns(() => 60);

            // Act
            await service.skipByFractionOfTotalSecondsAsync(0.5);

            // Assert
            audioPlayerMock.verify((x) => x.skipToSecondsAsync(30), Times.exactly(1));
        });

        it('should raise an event that playback was skipped', async () => {
            // Arrange
            const service: PlaybackService = createService();

            audioPlayerMock.setup((x) => x.totalSeconds).returns(() => 60);

            let receivedPlaybackSkipped: boolean = false;
            subscription.add(
                service.playbackSkipped$.subscribe(() => {
                    receivedPlaybackSkipped = true;
                }),
            );

            // Act
            await service.skipByFractionOfTotalSecondsAsync(0.5);

            // Assert
            expect(receivedPlaybackSkipped).toBeTruthy();
        });

        it.each([
            { position: 5, seconds: -10, target: 0 },
            { position: 55, seconds: 10, target: 60 },
        ])('seeks by seconds without moving outside the track', async ({ position, seconds, target }) => {
            const service: PlaybackService = createService();
            audioPlayerMock.setup((x) => x.progressSeconds).returns(() => position);
            audioPlayerMock.setup((x) => x.totalSeconds).returns(() => 60);
            audioPlayerMock.setup((x) => x.skipToSecondsAsync(target)).returns(async () => {});

            await service.skipBySecondsAsync(seconds);

            audioPlayerMock.verify((x) => x.skipToSecondsAsync(target), Times.once());
        });
    });

    describe('playPrevious', () => {
        it('should play the current track if there is a current track and playback lasted for more than 3 seconds', async () => {
            // Arrange
            const service: PlaybackService = createService();

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            await service.enqueueAndPlayTracksAsync(trackModels);
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);
            audioPlayerMock.setup((x) => x.progressSeconds).returns(() => 3.1);

            // Act
            await service.playPreviousAsync();

            // Assert
            audioPlayerMock.verify((x) => x.playAsync(trackModel1), Times.exactly(1));
            expect(service.isPlaying).toBeTruthy();
            expect(service.canPause).toBeTruthy();
            expect(service.canResume).toBeFalsy();
        });

        it('should play the previous track if found and playback lasted for less then 3 seconds', async () => {
            // Arrange
            const service: PlaybackService = createService();

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            await service.enqueueAndPlayTracksAsync(trackModels);
            queueMock.setup((x) => x.getPreviousTrack(trackModel1, false)).returns(() => trackModel2);
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);
            audioPlayerMock.setup((x) => x.progressSeconds).returns(() => 2.9);

            // Act
            await service.playPreviousAsync();
            // Assert
            audioPlayerMock.verify((x) => x.playAsync(trackModel2), Times.exactly(1));
            expect(service.isPlaying).toBeTruthy();
            expect(service.canPause).toBeTruthy();
            expect(service.canResume).toBeFalsy();
            expect(service.currentTrack).toBe(trackModel2);
        });

        it('should remain paused if playback was paused while the previous track was starting', async () => {
            // Arrange
            const service: PlaybackService = createService();

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            await service.enqueueAndPlayTracksAsync(trackModels);
            queueMock.setup((x) => x.getPreviousTrack(trackModel1, false)).returns(() => trackModel2);
            audioPlayerMock.reset();
            let isPaused: boolean = false;
            audioPlayerMock.setup((x) => x.isPaused).returns(() => isPaused);
            audioPlayerMock.setup((x) => x.progressSeconds).returns(() => 0);
            audioPlayerMock.setup((x) => x.pause()).callback(() => (isPaused = true));
            audioPlayerMock
                .setup((x) => x.playAsync(trackModel2))
                .returns(async () => {
                    isPaused = false;
                    await Promise.resolve();
                    service.pause();
                });

            // Act
            await service.playPreviousAsync();

            // Assert
            audioPlayerMock.verify((x) => x.pause(), Times.once());
            expect(service.currentTrack).toBe(trackModel2);
            expect(service.isPlaying).toBeTruthy();
            expect(service.canPause).toBeFalsy();
            expect(service.canResume).toBeTruthy();
        });

        it('should stop playback if a previous track was not found and playback lasted for less then 3 seconds', async () => {
            // Arrange
            const service: PlaybackService = createService();

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            await service.enqueueAndPlayTracksAsync(trackModels);
            queueMock.setup((x) => x.getPreviousTrack(trackModel1, false)).returns(() => undefined);
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);
            audioPlayerMock.setup((x) => x.progressSeconds).returns(() => 2.9);

            // Act
            await service.playPreviousAsync();

            // Assert
            audioPlayerMock.verify((x) => x.stop(), Times.exactly(1));
            expect(service.isPlaying).toBeFalsy();
            expect(service.canPause).toBeFalsy();
            expect(service.canResume).toBeTruthy();
            expect(service.currentTrack).toBeUndefined();
        });

        it('should raise an event that playback is stopped if a previous track was not found and playback lasted for less then 3 seconds.', async () => {
            // Arrange
            const service: PlaybackService = createService();

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            await service.enqueueAndPlayTracksAsync(trackModels);
            queueMock.setup((x) => x.getPreviousTrack(trackModel1, false)).returns(() => undefined);
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);
            audioPlayerMock.setup((x) => x.progressSeconds).returns(() => 2.9);
            let playbackIsStopped: boolean = false;

            subscription.add(
                service.playbackStopped$.subscribe(() => {
                    playbackIsStopped = true;
                }),
            );

            // Act
            await service.playPreviousAsync();

            // Assert
            expect(playbackIsStopped).toBeTruthy();
        });

        it('should set the current track to undefined before raising a stop event', async () => {
            // Arrange
            const service: PlaybackService = createService();

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            await service.enqueueAndPlayTracksAsync(trackModels);
            queueMock.setup((x) => x.getNextTrack(It.isAny(), false)).returns(() => undefined);
            let currentTrack: TrackModel | undefined;

            subscription.add(
                service.playbackStopped$.subscribe(() => {
                    currentTrack = service.currentTrack;
                }),
            );

            // Act
            await service.playPreviousAsync();

            // Assert
            expect(currentTrack).toBeUndefined();
        });

        it('should get the previous track without wrap around if loopMode is None', async () => {
            // Arrange
            const service: PlaybackService = createService();

            while (service.loopMode !== LoopMode.None) {
                service.toggleLoopMode();
            }

            // Act
            await service.playPreviousAsync();

            // Assert
            queueMock.verify((x) => x.getPreviousTrack(It.isAny(), false), Times.exactly(1));
        });

        it('should get the previous track with wrap around if loopMode is All', async () => {
            // Arrange
            const service: PlaybackService = createService();

            while (service.loopMode !== LoopMode.All) {
                service.toggleLoopMode();
            }

            // Act
            await service.playPreviousAsync();

            // Assert
            queueMock.verify((x) => x.getPreviousTrack(It.isAny(), true), Times.exactly(1));
        });

        it('should get the previous track with wrap around if loopMode is One', async () => {
            // Arrange
            const service: PlaybackService = createService();

            while (service.loopMode !== LoopMode.One) {
                service.toggleLoopMode();
            }

            // Act
            await service.playPreviousAsync();

            // Assert
            queueMock.verify((x) => x.getPreviousTrack(It.isAny(), false), Times.exactly(1));
        });

        it('should raise an event that playback has started, containing the current track and if a previous track is being played.', async () => {
            // Arrange
            const service: PlaybackService = createService();

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            await service.enqueueAndPlayTracksAsync(trackModels);
            queueMock.setup((x) => x.getPreviousTrack(trackModel1, false)).returns(() => trackModel2);
            let receivedTrack: TrackModel | undefined;
            let isPlayingPreviousTrack: boolean = false;
            subscription.add(
                service.playbackStarted$.subscribe((playbackStarted: PlaybackStarted) => {
                    receivedTrack = playbackStarted.currentTrack;
                    isPlayingPreviousTrack = playbackStarted.isPlayingPreviousTrack;
                }),
            );
            // Act
            await service.playPreviousAsync();

            // Assert
            expect(receivedTrack).toBe(trackModel2);
            expect(isPlayingPreviousTrack).toBeTruthy();
        });
    });

    describe('playNext', () => {
        it('should stop playback if a next track is not found', async () => {
            // Arrange
            const service: PlaybackService = createService();
            Object.defineProperty(service, '_progress', { value: new PlaybackProgress(10, 20) });

            queueMock.setup((x) => x.getNextTrack(It.isObjectWith<TrackModel>({ path: 'Path 1' }), false)).returns(() => undefined);
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);

            let progressChanged: boolean = false;
            subscription.add(
                service.progressChanged$.subscribe(() => {
                    progressChanged = true;
                }),
            );

            // Act
            await service.playNextAsync();

            // Assert
            audioPlayerMock.verify((x) => x.stop(), Times.exactly(1));
            audioPlayerMock.verify((x) => x.playAsync(It.isAny()), Times.never());
            expect(service.isPlaying).toBeFalsy();
            expect(service.canPause).toBeFalsy();
            expect(service.canResume).toBeTruthy();
            expect(service.progress.progressSeconds).toEqual(0);
            expect(service.progress.totalSeconds).toEqual(0);
            expect(service.currentTrack).toBeUndefined();
            expect(progressChanged).toBeTruthy();
        });

        it('should raise an event that playback is stopped if a next track is not found', async () => {
            // Arrange
            const service: PlaybackService = createService();

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            await service.enqueueAndPlayTracksAsync(trackModels);
            queueMock.setup((x) => x.getNextTrack(It.isObjectWith<TrackModel>({ path: 'Path 1' }), false)).returns(() => undefined);
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);
            let playbackIsStopped: boolean = false;

            subscription.add(
                service.playbackStopped$.subscribe(() => {
                    playbackIsStopped = true;
                }),
            );

            // Act
            await service.playNextAsync();

            // Assert
            expect(playbackIsStopped).toBeTruthy();
        });

        it('should set the current track to undefined before raising a stop event', async () => {
            // Arrange
            const service: PlaybackService = createService();

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            await service.enqueueAndPlayTracksAsync(trackModels);
            queueMock.setup((x) => x.getNextTrack(It.isObjectWith<TrackModel>({ path: 'Path 1' }), false)).returns(() => undefined);
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);
            let currentTrack: TrackModel | undefined;

            subscription.add(
                service.playbackStopped$.subscribe(() => {
                    currentTrack = service.currentTrack;
                }),
            );

            // Act
            await service.playNextAsync();

            // Assert
            expect(currentTrack).toBeUndefined();
        });

        it('should play the next track if found', async () => {
            // Arrange
            const service: PlaybackService = createService();

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            await service.enqueueAndPlayTracksAsync(trackModels);
            queueMock.setup((x) => x.getNextTrack(It.isObjectWith<TrackModel>({ path: 'Path 1' }), false)).returns(() => trackModel2);
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);

            // Act
            await service.playNextAsync();

            // Assert
            audioPlayerMock.verify((x) => x.stop(), Times.exactly(1));
            audioPlayerMock.verify((x) => x.playAsync(trackModel2), Times.exactly(1));
            expect(service.isPlaying).toBeTruthy();
            expect(service.canPause).toBeTruthy();
            expect(service.canResume).toBeFalsy();
            expect(service.currentTrack).toBe(trackModel2);
        });

        it('should get the next track without wrap around if loopMode is None', async () => {
            // Arrange
            const service: PlaybackService = createService();

            while (service.loopMode !== LoopMode.None) {
                service.toggleLoopMode();
            }

            // Act
            await service.playNextAsync();

            // Assert
            queueMock.verify((x) => x.getNextTrack(It.isAny(), false), Times.exactly(1));
        });
        it('should get the next track with wrap around if loopMode is All', async () => {
            // Arrange
            const service: PlaybackService = createService();

            while (service.loopMode !== LoopMode.All) {
                service.toggleLoopMode();
            }

            // Act
            await service.playNextAsync();

            // Assert
            queueMock.verify((x) => x.getNextTrack(It.isAny(), true), Times.exactly(1));
        });
        it('should get the next track with wrap around if loopMode is One', async () => {
            // Arrange
            const service: PlaybackService = createService();

            while (service.loopMode !== LoopMode.One) {
                service.toggleLoopMode();
            }

            // Act
            await service.playNextAsync();

            // Assert
            queueMock.verify((x) => x.getNextTrack(It.isAny(), false), Times.exactly(1));
        });

        it('should raise an event that playback has started, containing the current track and if a next track is being played.', async () => {
            // Arrange
            const service: PlaybackService = createService();

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            await service.enqueueAndPlayTracksAsync(trackModels);
            queueMock.setup((x) => x.getNextTrack(It.isObjectWith<TrackModel>({ path: 'Path 1' }), false)).returns(() => trackModel2);
            let receivedTrack: TrackModel | undefined;
            let isPlayingPreviousTrack: boolean = true;
            subscription.add(
                service.playbackStarted$.subscribe((playbackStarted: PlaybackStarted) => {
                    receivedTrack = playbackStarted.currentTrack;
                    isPlayingPreviousTrack = playbackStarted.isPlayingPreviousTrack;
                }),
            );

            // Act
            await service.playNextAsync();

            // Assert
            expect(receivedTrack).toBe(trackModel2);
            expect(isPlayingPreviousTrack).toBeFalsy();
        });

        it('should increase play count and date last played for the current track if progress is more than 80%', async () => {
            audioPlayerMock.setup((x) => x.progressSeconds).returns(() => 81);
            audioPlayerMock.setup((x) => x.totalSeconds).returns(() => 100);
            const service: PlaybackService = createService();
            const trackModelMock: IMock<TrackModel> = Mock.ofType<TrackModel>();
            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModelMock.object);
            await service.enqueueAndPlayTracksAsync([trackModelMock.object]);

            // Act
            await service.playNextAsync();

            // Assert
            trackModelMock.verify((x) => x.increasePlayCountAndDateLastPlayed(), Times.once());
        });

        it('should save play count and date last played for the current track if progress is more than 80%', async () => {
            audioPlayerMock.setup((x) => x.progressSeconds).returns(() => 81);
            audioPlayerMock.setup((x) => x.totalSeconds).returns(() => 100);
            const service: PlaybackService = createService();
            const trackModelMock: IMock<TrackModel> = Mock.ofType<TrackModel>();
            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModelMock.object);
            await service.enqueueAndPlayTracksAsync([trackModelMock.object]);
            service.getCurrentProgress();

            // Act
            await service.playNextAsync();

            // Assert
            trackServiceMock.verify((x) => x.savePlayCountAndDateLastPlayed(trackModelMock.object), Times.once());
        });

        it('should increase skip count for the current track if progress is less than 80%', async () => {
            audioPlayerMock.setup((x) => x.progressSeconds).returns(() => 79);
            audioPlayerMock.setup((x) => x.totalSeconds).returns(() => 100);
            const service: PlaybackService = createService();
            const trackModelMock: IMock<TrackModel> = Mock.ofType<TrackModel>();
            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModelMock.object);
            await service.enqueueAndPlayTracksAsync([trackModelMock.object]);

            // Act
            await service.playNextAsync();

            // Assert
            trackModelMock.verify((x) => x.increaseSkipCount(), Times.once());
        });

        it('should save skip count for the current track if progress is less than 80%', async () => {
            audioPlayerMock.setup((x) => x.progressSeconds).returns(() => 79);
            audioPlayerMock.setup((x) => x.totalSeconds).returns(() => 100);
            const service: PlaybackService = createService();
            const trackModelMock: IMock<TrackModel> = Mock.ofType<TrackModel>();
            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModelMock.object);
            await service.enqueueAndPlayTracksAsync([trackModelMock.object]);

            // Act
            await service.playNextAsync();

            // Assert
            trackServiceMock.verify((x) => x.saveSkipCount(trackModelMock.object), Times.once());
        });
    });

    describe('volume', () => {
        it('should return the volume', () => {
            // Arrange
            const service: PlaybackService = createService();

            // Act
            const volume: number = service.volume;

            // Assert
            expect(volume).toEqual(0.6);
        });

        it('should set the provided volume if a volume between 0 and 1 exclusive is provided', () => {
            // Arrange
            const service: PlaybackService = createService();

            mathExtensionsMock.setup((x) => x.clamp(0.8, 0, 1)).returns(() => 0.8);

            // Act
            service.volume = 0.8;

            // Assert
            expect(service.volume).toEqual(0.8);
        });

        it('should set the audio player volume to the provided volume if a volume between 0 and 1 exclusive is provided', () => {
            // Arrange
            const service: PlaybackService = createService();

            mathExtensionsMock.setup((x) => x.clamp(0.8, 0, 1)).returns(() => 0.8);

            // Act
            service.volume = 0.8;

            // Assert
            audioPlayerMock.verify((x) => x.setVolume(0.8, It.isAny()), Times.exactly(1));
        });

        it('should save the provided volume in the settings if a volume between 0 and 1 exclusive is provided', () => {
            // Arrange
            const service: PlaybackService = createService();

            mathExtensionsMock.setup((x) => x.clamp(0.8, 0, 1)).returns(() => 0.8);

            // Act
            service.volume = 0.8;

            // Assert
            expect(settingsStub.volume).toEqual(0.8);
        });

        it('should set the provided volume if a volume of 0 is provided', () => {
            // Arrange
            const service: PlaybackService = createService();

            mathExtensionsMock.setup((x) => x.clamp(0, 0, 1)).returns(() => 0);

            // Act
            service.volume = 0;

            // Assert
            expect(service.volume).toEqual(0);
        });

        it('should set the audio player volume to the provided volume if a volume of 0 is provided', () => {
            // Arrange
            const service: PlaybackService = createService();

            mathExtensionsMock.setup((x) => x.clamp(0, 0, 1)).returns(() => 0);

            // Act
            service.volume = 0;

            // Assert
            audioPlayerMock.verify((x) => x.setVolume(0, It.isAny()), Times.exactly(1));
        });

        it('should save the provided volume in the settings if a volume of 0 is provided', () => {
            // Arrange
            const service: PlaybackService = createService();

            mathExtensionsMock.setup((x) => x.clamp(0, 0, 1)).returns(() => 0);

            // Act
            service.volume = 0;

            // Assert
            expect(settingsStub.volume).toEqual(0);
        });

        it('should set the provided volume if a volume of 1 is provided', () => {
            // Arrange
            const service: PlaybackService = createService();

            mathExtensionsMock.setup((x) => x.clamp(1, 0, 1)).returns(() => 1);

            // Act
            service.volume = 1;

            // Assert
            expect(service.volume).toEqual(1);
        });

        it('should set the audio player volume to the provided volume if a volume of 1 is provided', () => {
            // Arrange
            const service: PlaybackService = createService();

            mathExtensionsMock.setup((x) => x.clamp(1, 0, 1)).returns(() => 1);

            // Act
            service.volume = 1;

            // Assert
            audioPlayerMock.verify((x) => x.setVolume(1, It.isAny()), Times.exactly(1));
        });

        it('should save the provided volume in the settings if a volume of 1 is provided', () => {
            // Arrange
            const service: PlaybackService = createService();

            mathExtensionsMock.setup((x) => x.clamp(1, 0, 1)).returns(() => 1);

            // Act
            service.volume = 1;

            // Assert
            expect(settingsStub.volume).toEqual(1);
        });

        it('should set the volume to 0 if a volume smaller than 0 is provided', () => {
            // Arrange
            const service: PlaybackService = createService();

            mathExtensionsMock.setup((x) => x.clamp(-0.5, 0, 1)).returns(() => 0);

            // Act
            service.volume = -0.5;

            // Assert
            expect(service.volume).toEqual(0);
        });

        it('should set the audio player volume to 0 if a volume smaller than 0 is provided', () => {
            // Arrange
            const service: PlaybackService = createService();

            mathExtensionsMock.setup((x) => x.clamp(-0.5, 0, 1)).returns(() => 0);

            // Act
            service.volume = -0.5;

            // Assert
            audioPlayerMock.verify((x) => x.setVolume(0, It.isAny()), Times.exactly(1));
        });

        it('should save a volume of 0 in the settings if a volume smaller than 0 is provided', () => {
            // Arrange
            const service: PlaybackService = createService();

            mathExtensionsMock.setup((x) => x.clamp(-0.5, 0, 1)).returns(() => 0);

            // Act
            service.volume = -0.5;

            // Assert
            expect(settingsStub.volume).toEqual(0);
        });

        it('should set the volume to 1 if a volume greater than 1 is provided', () => {
            // Arrange
            const service: PlaybackService = createService();

            mathExtensionsMock.setup((x) => x.clamp(1.5, 0, 1)).returns(() => 1);

            // Act
            service.volume = 1.5;

            // Assert
            expect(service.volume).toEqual(1);
        });

        it('should set the audio player volume to 1 if a volume greater than 1 is provided', () => {
            // Arrange
            const service: PlaybackService = createService();

            mathExtensionsMock.setup((x) => x.clamp(1.5, 0, 1)).returns(() => 1);

            // Act
            service.volume = 1.5;

            // Assert
            audioPlayerMock.verify((x) => x.setVolume(1, It.isAny()), Times.exactly(1));
        });

        it('should save a volume of 1 in the settings if a volume greater than 1 is provided', () => {
            // Arrange
            const service: PlaybackService = createService();

            mathExtensionsMock.setup((x) => x.clamp(1.5, 0, 1)).returns(() => 1);

            // Act
            service.volume = 1.5;

            // Assert
            expect(settingsStub.volume).toEqual(1);
        });

        it('should apply track ReplayGain multiplier when normalization is enabled in track mode', async () => {
            // Arrange
            settingsStub.useReplayGainNormalization = true;
            settingsStub.replayGainMode = 'track';
            settingsStub.replayGainPreAmp = 0;
            settingsStub.replayGainPreventClipping = false;
            mathExtensionsMock.setup((x) => x.clamp(1, 0, 1)).returns(() => 1);

            const replayGainTrack: Track = new Track('ReplayGain track 1');
            replayGainTrack.replayGainTrackGain = -6;
            replayGainTrack.replayGainTrackPeak = 1;

            const replayGainTrackModel: TrackModel = new TrackModel(replayGainTrack, dateTimeMock.object, translatorServiceMock.object, '');

            const service: PlaybackService = createService();
            queueMock.setup((x) => x.getFirstTrack()).returns(() => replayGainTrackModel);
            await service.enqueueAndPlayTracksAsync([replayGainTrackModel]);
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);

            // Act
            service.volume = 1;

            // Assert
            const expectedMultiplier: number = Math.pow(10, -6 / 20);
            audioPlayerMock.verify(
                (x) =>
                    x.setVolume(
                        1,
                        It.is((v: number) => Math.abs(v - expectedMultiplier) < 0.000001),
                    ),
                Times.once(),
            );
        });

        it('should apply album ReplayGain multiplier when normalization is enabled in album mode', async () => {
            // Arrange
            settingsStub.useReplayGainNormalization = true;
            settingsStub.replayGainMode = 'album';
            settingsStub.replayGainPreAmp = 0;
            settingsStub.replayGainPreventClipping = false;
            mathExtensionsMock.setup((x) => x.clamp(1, 0, 1)).returns(() => 1);

            const replayGainTrack: Track = new Track('ReplayGain track 2');
            replayGainTrack.replayGainTrackGain = 0;
            replayGainTrack.replayGainAlbumGain = -3;
            replayGainTrack.replayGainAlbumPeak = 1;

            const replayGainTrackModel: TrackModel = new TrackModel(replayGainTrack, dateTimeMock.object, translatorServiceMock.object, '');

            const service: PlaybackService = createService();
            queueMock.setup((x) => x.getFirstTrack()).returns(() => replayGainTrackModel);
            await service.enqueueAndPlayTracksAsync([replayGainTrackModel]);
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);

            // Act
            service.volume = 1;

            // Assert
            const expectedMultiplier: number = Math.pow(10, -3 / 20);
            audioPlayerMock.verify(
                (x) =>
                    x.setVolume(
                        1,
                        It.is((v: number) => Math.abs(v - expectedMultiplier) < 0.000001),
                    ),
                Times.once(),
            );
        });

        it('should apply ReplayGain preamp before setting volume', async () => {
            // Arrange
            settingsStub.useReplayGainNormalization = true;
            settingsStub.replayGainMode = 'track';
            settingsStub.replayGainPreAmp = 6;
            settingsStub.replayGainPreventClipping = false;
            mathExtensionsMock.setup((x) => x.clamp(1, 0, 1)).returns(() => 1);

            const replayGainTrack: Track = new Track('ReplayGain track 3');
            replayGainTrack.replayGainTrackGain = -6;
            replayGainTrack.replayGainTrackPeak = 1;

            const replayGainTrackModel: TrackModel = new TrackModel(replayGainTrack, dateTimeMock.object, translatorServiceMock.object, '');

            const service: PlaybackService = createService();
            queueMock.setup((x) => x.getFirstTrack()).returns(() => replayGainTrackModel);
            await service.enqueueAndPlayTracksAsync([replayGainTrackModel]);
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);

            // Act
            service.volume = 1;

            // Assert
            audioPlayerMock.verify(
                (x) =>
                    x.setVolume(
                        1,
                        It.is((v: number) => Math.abs(v - 1) < 0.000001),
                    ),
                Times.once(),
            );
        });

        it('should prevent clipping when ReplayGain clipping prevention is enabled', async () => {
            // Arrange
            settingsStub.useReplayGainNormalization = true;
            settingsStub.replayGainMode = 'track';
            settingsStub.replayGainPreAmp = 0;
            settingsStub.replayGainPreventClipping = true;
            mathExtensionsMock.setup((x) => x.clamp(1, 0, 1)).returns(() => 1);

            const replayGainTrack: Track = new Track('ReplayGain track 4');
            replayGainTrack.replayGainTrackGain = 6;
            replayGainTrack.replayGainTrackPeak = 2;

            const replayGainTrackModel: TrackModel = new TrackModel(replayGainTrack, dateTimeMock.object, translatorServiceMock.object, '');

            const service: PlaybackService = createService();
            queueMock.setup((x) => x.getFirstTrack()).returns(() => replayGainTrackModel);
            await service.enqueueAndPlayTracksAsync([replayGainTrackModel]);
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);

            // Act
            service.volume = 1;

            // Assert
            audioPlayerMock.verify(
                (x) =>
                    x.setVolume(
                        1,
                        It.is((v: number) => Math.abs(v - 0.5) < 0.000001),
                    ),
                Times.once(),
            );
        });

        it('should clamp effective volume to 1 after applying ReplayGain multiplier', async () => {
            // Arrange
            settingsStub.useReplayGainNormalization = true;
            settingsStub.replayGainMode = 'track';
            settingsStub.replayGainPreAmp = 0;
            settingsStub.replayGainPreventClipping = false;
            mathExtensionsMock.setup((x) => x.clamp(0.8, 0, 1)).returns(() => 0.8);

            const replayGainTrack: Track = new Track('ReplayGain track 5');
            replayGainTrack.replayGainTrackGain = 6;
            replayGainTrack.replayGainTrackPeak = 1;

            const replayGainTrackModel: TrackModel = new TrackModel(replayGainTrack, dateTimeMock.object, translatorServiceMock.object, '');

            const service: PlaybackService = createService();
            queueMock.setup((x) => x.getFirstTrack()).returns(() => replayGainTrackModel);
            await service.enqueueAndPlayTracksAsync([replayGainTrackModel]);
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);

            // Act
            service.volume = 0.8;

            // Assert
            // ReplayGain of 6 dB = 10^(6/20) ≈ 1.995 multiplier
            audioPlayerMock.verify(
                (x) =>
                    x.setVolume(
                        0.8,
                        It.is((v: number) => v > 1.99 && v < 2.0),
                    ),
                Times.once(),
            );
        });

        it('should fall back to track tags when album mode is selected but album tags are missing', async () => {
            // Arrange
            settingsStub.useReplayGainNormalization = true;
            settingsStub.replayGainMode = 'album';
            settingsStub.replayGainPreAmp = 0;
            settingsStub.replayGainPreventClipping = false;
            mathExtensionsMock.setup((x) => x.clamp(1, 0, 1)).returns(() => 1);

            const replayGainTrack: Track = new Track('ReplayGain fallback track');
            replayGainTrack.replayGainTrackGain = -4;
            replayGainTrack.replayGainTrackPeak = 0.9;
            // Album tags remain at default 0 (no album tags)

            const replayGainTrackModel: TrackModel = new TrackModel(replayGainTrack, dateTimeMock.object, translatorServiceMock.object, '');

            const service: PlaybackService = createService();
            queueMock.setup((x) => x.getFirstTrack()).returns(() => replayGainTrackModel);
            await service.enqueueAndPlayTracksAsync([replayGainTrackModel]);
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);

            // Act
            service.volume = 1;

            // Assert
            const expectedMultiplier: number = Math.pow(10, -4 / 20);
            audioPlayerMock.verify(
                (x) =>
                    x.setVolume(
                        1,
                        It.is((v: number) => Math.abs(v - expectedMultiplier) < 0.000001),
                    ),
                Times.once(),
            );
        });

        it('should fall back to album tags when track mode is selected but track tags are missing', async () => {
            // Arrange
            settingsStub.useReplayGainNormalization = true;
            settingsStub.replayGainMode = 'track';
            settingsStub.replayGainPreAmp = 0;
            settingsStub.replayGainPreventClipping = false;
            mathExtensionsMock.setup((x) => x.clamp(1, 0, 1)).returns(() => 1);

            const replayGainTrack: Track = new Track('ReplayGain fallback album');
            replayGainTrack.replayGainAlbumGain = -5;
            replayGainTrack.replayGainAlbumPeak = 0.95;
            // Track tags remain at default 0 (no track tags)

            const replayGainTrackModel: TrackModel = new TrackModel(replayGainTrack, dateTimeMock.object, translatorServiceMock.object, '');

            const service: PlaybackService = createService();
            queueMock.setup((x) => x.getFirstTrack()).returns(() => replayGainTrackModel);
            await service.enqueueAndPlayTracksAsync([replayGainTrackModel]);
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);

            // Act
            service.volume = 1;

            // Assert
            const expectedMultiplier: number = Math.pow(10, -5 / 20);
            audioPlayerMock.verify(
                (x) =>
                    x.setVolume(
                        1,
                        It.is((v: number) => Math.abs(v - expectedMultiplier) < 0.000001),
                    ),
                Times.once(),
            );
        });

        it('should assume peak of 1.0 when gain tag exists but peak tag is missing', async () => {
            // Arrange
            settingsStub.useReplayGainNormalization = true;
            settingsStub.replayGainMode = 'track';
            settingsStub.replayGainPreAmp = 6;
            settingsStub.replayGainPreventClipping = true;
            mathExtensionsMock.setup((x) => x.clamp(1, 0, 1)).returns(() => 1);

            const replayGainTrack: Track = new Track('ReplayGain no-peak track');
            replayGainTrack.replayGainTrackGain = -3;
            // Peak remains at default 0 (no peak tag) → should be treated as 1.0

            const replayGainTrackModel: TrackModel = new TrackModel(replayGainTrack, dateTimeMock.object, translatorServiceMock.object, '');

            const service: PlaybackService = createService();
            queueMock.setup((x) => x.getFirstTrack()).returns(() => replayGainTrackModel);
            await service.enqueueAndPlayTracksAsync([replayGainTrackModel]);
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);

            // Act
            service.volume = 1;

            // Assert
            // gain=-3 + preamp=6 → +3dB → multiplier ≈ 1.413
            // clipping cap = 1/1.0 = 1.0 → clamped to 1.0
            audioPlayerMock.verify(
                (x) =>
                    x.setVolume(
                        1,
                        It.is((v: number) => Math.abs(v - 1) < 0.000001),
                    ),
                Times.once(),
            );
        });
    });

    describe('playbackQueue', () => {
        it('should return an empty queue if it has no tracks', () => {
            // Arrange
            queueMock.reset();
            queueMock.setup((x) => x.tracks).returns(() => []);
            queueMock.setup((x) => x.tracksInPlaybackOrder).returns(() => []);

            const service: PlaybackService = createService();

            // Act
            const queue: TrackModels = service.playbackQueue;

            // Assert
            expect(queue.tracks.length).toEqual(0);
        });

        it('should return the queued tracks if the queue has tracks', () => {
            // Arrange
            queueMock.reset();
            queueMock.setup((x) => x.tracks).returns(() => tracks.tracks);
            queueMock.setup((x) => x.tracksInPlaybackOrder).returns(() => tracks.tracks);

            const service: PlaybackService = createService();

            // Act
            const queue: TrackModels = service.playbackQueue;

            // Assert
            expect(queue.tracks.length).toEqual(4);
            expect(queue.tracks[0]).toBe(tracks.tracks[0]);
            expect(queue.tracks[1]).toBe(tracks.tracks[1]);
            expect(queue.tracks[2]).toBe(tracks.tracks[2]);
            expect(queue.tracks[3]).toBe(tracks.tracks[3]);
        });
    });

    describe('playQueuedTrack', () => {
        it('should start playback', async () => {
            // Arrange
            const service: PlaybackService = createService();

            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);
            audioPlayerMock.setup((x) => x.stop()).verifiable(Times.once(), ExpectedCallType.InSequence);
            audioPlayerMock.setup((x) => x.playAsync(trackModel2)).verifiable(Times.once(), ExpectedCallType.InSequence);

            // Act
            await service.playQueuedTrackAsync(trackModel2);

            // Assert
            audioPlayerMock.verifyAll();
            expect(service.currentTrack).toBe(trackModel2);
            expect(service.canPause).toBeTruthy();
            expect(service.canResume).toBeFalsy();
            expect(service.isPlaying).toBeTruthy();
        });

        it('should raise an event that playback has started, containing the current track and if a next track is being played.', async () => {
            // Arrange
            const service: PlaybackService = createService();

            let receivedTrack: TrackModel | undefined;
            let isPlayingPreviousTrack: boolean = true;
            subscription.add(
                service.playbackStarted$.subscribe((playbackStarted: PlaybackStarted) => {
                    receivedTrack = playbackStarted.currentTrack;
                    isPlayingPreviousTrack = playbackStarted.isPlayingPreviousTrack;
                }),
            );

            // Act
            await service.playQueuedTrackAsync(trackModel2);

            // Assert
            expect(receivedTrack).toBe(trackModel2);
            expect(isPlayingPreviousTrack).toBeFalsy();
        });
    });

    describe('togglePlayback', () => {
        it('should resume playback if paused', async () => {
            // Arrange
            const service: PlaybackService = createService();

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            await service.enqueueAndPlayTracksAsync(trackModels);
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);
            service.pause();

            // Act
            await service.togglePlaybackAsync();

            // Assert
            expect(service.canPause).toBeTruthy();
            expect(service.canResume).toBeFalsy();
            audioPlayerMock.verify((x) => x.resumeAsync(), Times.once());
        });

        it('should pause playback if playing', async () => {
            // Arrange
            const service: PlaybackService = createService();

            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            await service.enqueueAndPlayTracksAsync(trackModels);
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);

            // Act
            await service.togglePlaybackAsync();

            // Assert
            expect(service.canPause).toBeFalsy();
            expect(service.canResume).toBeTruthy();
            audioPlayerMock.verify((x) => x.pause(), Times.once());
        });
    });

    describe('removeFromQueue', () => {
        it('should not remove tracks when tracksToRemove is empty', () => {
            // Arrange
            const service: PlaybackService = createService();

            // Act
            service.removeFromQueue([]);

            // Assert
            queueMock.verify((x) => x.removeTracks(It.isAny()), Times.never());
        });

        it('should remove tracks when tracksToRemove has items', () => {
            // Arrange
            const service: PlaybackService = createService();

            // Act
            service.removeFromQueue([trackModel1]);

            // Assert
            queueMock.verify((x) => x.removeTracks([trackModel1]), Times.once());
        });

        it('should save queue after debounce when tracks are removed', () => {
            // Arrange
            jest.useFakeTimers();
            settingsStub.rememberPlaybackStateAfterRestart = true;
            const service: PlaybackService = createService();

            // Act
            service.removeFromQueue([trackModel1]);

            // Assert
            queuePersisterMock.verify((x) => x.save(It.isAny(), It.isAny(), It.isAny()), Times.never());

            jest.runAllTimers();

            queuePersisterMock.verify((x) => x.save(It.isAny(), It.isAny(), It.isAny()), Times.once());
            jest.useRealTimers();
        });
    });

    describe('clearQueue', () => {
        it('should remove all tracks from the queue', () => {
            // Arrange
            queueMock.setup((x) => x.tracks).returns(() => tracks.tracks);
            const service: PlaybackService = createService();

            // Act
            service.clearQueue();

            // Assert
            queueMock.verify((x) => x.removeTracks(tracks.tracks), Times.once());
        });

        it('should save queue after debounce when the queue is cleared', () => {
            // Arrange
            jest.useFakeTimers();
            settingsStub.rememberPlaybackStateAfterRestart = true;
            queueMock.setup((x) => x.tracks).returns(() => tracks.tracks);
            const service: PlaybackService = createService();

            // Act
            service.clearQueue();
            jest.runAllTimers();

            // Assert
            queuePersisterMock.verify((x) => x.save(It.isAny(), It.isAny(), It.isAny()), Times.once());
            jest.useRealTimers();
        });
    });

    describe('reorderQueue', () => {
        it('should move tracks in queue from previous index to current index', () => {
            // Arrange
            const service: PlaybackService = createService();

            // Act
            service.reorderQueue(4, 3);

            // Assert
            queueMock.verify((x) => x.moveTrackInPlaybackOrder(4, 3), Times.once());
        });

        it('should save queue after debounce when remember playback state is enabled', () => {
            // Arrange
            jest.useFakeTimers();
            settingsStub.rememberPlaybackStateAfterRestart = true;
            const service: PlaybackService = createService();

            // Act
            service.reorderQueue(4, 3);

            // Assert
            queuePersisterMock.verify((x) => x.save(It.isAny(), It.isAny(), It.isAny()), Times.never());

            jest.runAllTimers();

            queuePersisterMock.verify((x) => x.save(It.isAny(), It.isAny(), It.isAny()), Times.once());
            jest.useRealTimers();
        });

        it('should debounce queue saves when reordered repeatedly', () => {
            // Arrange
            jest.useFakeTimers();
            settingsStub.rememberPlaybackStateAfterRestart = true;
            const service: PlaybackService = createService();

            // Act
            service.reorderQueue(4, 3);
            service.reorderQueue(3, 2);
            service.reorderQueue(2, 1);

            // Assert
            jest.runAllTimers();

            queuePersisterMock.verify((x) => x.save(It.isAny(), It.isAny(), It.isAny()), Times.once());
            jest.useRealTimers();
        });
    });

    describe('addTracksToQueueAsync', () => {
        it('should not add tracks to the queue if tracksToAdd is empty', async () => {
            // Arrange
            const service: PlaybackService = createService();

            // Act
            await service.addTracksToQueueAsync([]);

            // Assert
            mediaSessionServiceMock.verify((x) => x.keepAlive(), Times.never());
            queueMock.verify((x) => x.addTracks(It.isAny()), Times.never());
            notificationServiceMock.verify((x) => x.singleTrackAddedToPlaybackQueueAsync(), Times.never());
            notificationServiceMock.verify((x) => x.multipleTracksAddedToPlaybackQueueAsync(It.isAny()), Times.never());
        });

        it('should add tracks to the queue if tracksToAdd has tracks', async () => {
            // Arrange
            const service: PlaybackService = createService();

            // Act
            await service.addTracksToQueueAsync([trackModel1]);

            // Assert
            queueMock.verify((x) => x.addTracks([trackModel1]), Times.once());
            notificationServiceMock.verify((x) => x.singleTrackAddedToPlaybackQueueAsync(), Times.exactly(1));
        });

        it('should make sure that media keys work when tracks are added while nothing is playing', async () => {
            // Arrange
            const service: PlaybackService = createService();

            // Act
            await service.addTracksToQueueAsync([trackModel1]);

            // Assert
            mediaSessionServiceMock.verify((x) => x.keepAlive(), Times.once());
        });

        it('should not touch the media session when tracks are added while a track is playing', async () => {
            // Arrange
            const service: PlaybackService = createService();
            await service.playQueuedTrackAsync(trackModel1);

            // Act
            await service.addTracksToQueueAsync([trackModel2]);

            // Assert
            mediaSessionServiceMock.verify((x) => x.keepAlive(), Times.never());
        });

        it('should save queue after debounce when tracks are added', async () => {
            // Arrange
            jest.useFakeTimers();
            settingsStub.rememberPlaybackStateAfterRestart = true;
            const service: PlaybackService = createService();

            // Act
            await service.addTracksToQueueAsync([trackModel1]);

            // Assert
            queuePersisterMock.verify((x) => x.save(It.isAny(), It.isAny(), It.isAny()), Times.never());

            jest.runAllTimers();

            queuePersisterMock.verify((x) => x.save(It.isAny(), It.isAny(), It.isAny()), Times.once());
            jest.useRealTimers();
        });
    });

    describe('addArtistToQueueAsync', () => {
        it('should get tracks for the given artist and artistType', async () => {
            // Arrange
            const service: PlaybackService = createService();
            const artistToAdd: ArtistModel = createArtistModel('artist1');

            // Act
            await service.addArtistToQueueAsync(artistToAdd, ArtistType.trackArtists);

            // Assert
            trackServiceMock.verify((x) => x.getTracksForArtists([artistToAdd], ArtistType.trackArtists), Times.exactly(1));
        });

        it('should order tracks for the artist byAlbum', async () => {
            // Arrange
            const service: PlaybackService = createService();
            const artistToAdd: ArtistModel = createArtistModel('artist1');

            // Act
            await service.addArtistToQueueAsync(artistToAdd, ArtistType.trackArtists);

            // Assert
            trackSorterMock.verify((x) => x.sortByAlbum(tracks.tracks), Times.exactly(1));
        });

        it('should add tracks to the queue ordered by album', async () => {
            // Arrange
            const service: PlaybackService = createService();
            const artistToAdd: ArtistModel = createArtistModel('artist1');

            // Act
            await service.addArtistToQueueAsync(artistToAdd, ArtistType.trackArtists);

            // Assert
            queueMock.verify((x) => x.addTracks(orderedTrackModels), Times.exactly(1));
            notificationServiceMock.verify((x) => x.multipleTracksAddedToPlaybackQueueAsync(4), Times.exactly(1));
        });
    });

    describe('addGenreToQueueAsync', () => {
        it('should get tracks for the given genre', async () => {
            // Arrange
            const service: PlaybackService = createService();
            const genreName = 'genre1';
            const genreToAdd: GenreModel = new GenreModel(genreName, translatorServiceMock.object);

            // Act
            await service.addGenreToQueueAsync(genreToAdd);

            // Assert
            trackServiceMock.verify((x) => x.getTracksForGenres([genreName]), Times.once());
            translatorServiceMock.verify((x) => x.get(It.isAny()), Times.never());
        });

        it('should get tracks for unknown genre', async () => {
            // Arrange
            const service: PlaybackService = createService();
            const genreName = '';
            const genreToAdd: GenreModel = new GenreModel(genreName, translatorServiceMock.object);

            // Act
            await service.addGenreToQueueAsync(genreToAdd);

            // Assert
            trackServiceMock.verify((x) => x.getTracksForGenres([genreName]), Times.once());
            translatorServiceMock.verify((x) => x.get(It.isAny()), Times.never());
        });

        it('should order tracks for the artist byAlbum', async () => {
            // Arrange
            const service: PlaybackService = createService();
            const genreToAdd: GenreModel = new GenreModel('genre1', translatorServiceMock.object);

            // Act
            await service.addGenreToQueueAsync(genreToAdd);

            // Assert
            trackSorterMock.verify((x) => x.sortByAlbum(tracks.tracks), Times.exactly(1));
        });

        it('should add tracks to the queue ordered by album', async () => {
            // Arrange
            const service: PlaybackService = createService();
            const genreToAdd: GenreModel = new GenreModel('genre1', translatorServiceMock.object);

            // Act
            await service.addGenreToQueueAsync(genreToAdd);

            // Assert
            queueMock.verify((x) => x.addTracks(orderedTrackModels), Times.exactly(1));
            notificationServiceMock.verify((x) => x.multipleTracksAddedToPlaybackQueueAsync(4), Times.exactly(1));
        });
    });

    describe('addAlbumToQueueAsync', () => {
        it('should get tracks for the given album', async () => {
            // Arrange
            const service: PlaybackService = createService();

            // Act
            await service.addAlbumToQueueAsync(album1);

            // Assert
            trackServiceMock.verify((x) => x.getTracksForAlbums([album1.albumKey]), Times.exactly(1));
        });

        it('should order tracks for the album byAlbum', async () => {
            // Arrange
            const service: PlaybackService = createService();

            // Act
            await service.addAlbumToQueueAsync(album1);

            // Assert
            trackSorterMock.verify((x) => x.sortByAlbum(tracks.tracks), Times.exactly(1));
        });

        it('should add tracks to the queue ordered by album', async () => {
            // Arrange
            const service: PlaybackService = createService();

            // Act
            await service.addAlbumToQueueAsync(album1);

            // Assert
            queueMock.verify((x) => x.addTracks(orderedTrackModels), Times.exactly(1));
            notificationServiceMock.verify((x) => x.multipleTracksAddedToPlaybackQueueAsync(4), Times.exactly(1));
        });
    });

    describe('addPlaylistToQueueAsync', () => {
        test.todo('should write tests');
    });

    describe('playbackFailed', () => {
        it('should stop playback and make sure that media keys work', async () => {
            // Arrange
            const service: PlaybackService = createService();
            await service.playQueuedTrackAsync(trackModel1);

            // Act
            playbackFailed.next('Path 1');
            await new Promise((resolve) => setTimeout(resolve));

            // Assert
            dialogServiceMock.verify((x) => x.cannotPlayAudioFileAsync(), Times.once());
            expect(service.currentTrack).toBeUndefined();
            mediaSessionServiceMock.verify((x) => x.keepAlive(), Times.once());
        });

        describe.each([
            ['while starting', true],
            ['after starting', false],
        ])('when a track fails %s', (_, failsWhileStarting) => {
            let playedPaths: string[];
            let unplayablePaths: string[];
            let service: PlaybackService;

            const flushAsync = (): Promise<void> => jest.advanceTimersByTimeAsync(20);

            beforeEach(() => {
                jest.useFakeTimers();
                playedPaths = [];
                unplayablePaths = [];
                const queue = new Queue(new Shuffler(), loggerMock.object, settingsStub);
                queueMock = { object: queue } as IMock<Queue>;
                audioPlayerMock
                    .setup((x) => x.playAsync(It.isAny()))
                    .returns(async (track: TrackModel) => {
                        playedPaths.push(track.path);

                        if (!unplayablePaths.includes(track.path)) {
                            return;
                        }

                        if (failsWhileStarting) {
                            await Promise.resolve();
                            playbackFailed.next(track.path);
                        } else {
                            setTimeout(() => playbackFailed.next(track.path));
                        }
                    });
                service = createService();
            });

            afterEach(() => {
                jest.useRealTimers();
            });

            const expectPlayed = (paths: string[], currentPath: string | undefined, numberOfErrors: number): void => {
                expect(playedPaths).toEqual(paths);
                expect(service.currentTrack?.path).toEqual(currentPath);
                dialogServiceMock.verify((x) => x.cannotPlayAudioFileAsync(), Times.exactly(numberOfErrors));
            };

            it('should skip it when the previous track has finished', async () => {
                unplayablePaths = ['Path 2', 'Path 3'];
                await service.enqueueAndPlayTracksAsync(trackModels);

                playbackFinished.next();
                await flushAsync();

                expectPlayed(['Path 1', 'Path 2', 'Path 3', 'Path 4'], 'Path 4', 0);
            });

            it('should skip it in the same direction when playing the next or previous track', async () => {
                unplayablePaths = ['Path 2'];
                await service.enqueueAndPlayTracksAsync(trackModels);

                await service.playNextAsync();
                await flushAsync();
                await service.playPreviousAsync();
                await flushAsync();

                expectPlayed(['Path 1', 'Path 2', 'Path 3', 'Path 2', 'Path 1'], 'Path 1', 0);
            });

            it('should skip it when it is the first track of an album', async () => {
                unplayablePaths = ['Path 1'];

                await service.enqueueAndPlayTracksAsync(trackModels);
                await flushAsync();

                expectPlayed(['Path 1', 'Path 2'], 'Path 2', 0);
            });

            it('should show an error when it was chosen by the user', async () => {
                unplayablePaths = ['Path 2'];

                await service.enqueueAndPlayTracksStartingFromGivenTrackAsync(trackModels, trackModel2);
                await flushAsync();

                expectPlayed(['Path 2'], undefined, 1);
            });

            it('should show an error when there is no next track', async () => {
                unplayablePaths = ['Path 2'];
                await service.enqueueAndPlayTracksAsync([trackModel1, trackModel2]);

                playbackFinished.next();
                await flushAsync();

                expectPlayed(['Path 1', 'Path 2'], undefined, 1);
            });

            it('should try each track only once when looping and none can be played', async () => {
                unplayablePaths = ['Path 1', 'Path 2', 'Path 3', 'Path 4'];
                service.toggleLoopMode();

                await service.enqueueAndPlayTracksAsync(trackModels);
                await flushAsync();

                expectPlayed(['Path 1', 'Path 2', 'Path 3', 'Path 4'], undefined, 1);
            });
        });
    });

    describe('RestoreQueueIfNeededAsync', () => {
        it.each([
            [1, () => [trackModel1]],
            [0, () => []],
        ])(
            'should make sure that media keys work if tracks are restored (%s tracks)',
            async (count: number, getTracks: () => TrackModel[]) => {
                // Arrange
                settingsStub.rememberPlaybackStateAfterRestart = true;
                queuePersisterMock
                    .setup((x) => x.restoreAsync())
                    .returns(() => Promise.resolve(new QueueRestoreInfo(getTracks(), [], undefined, 0)));
                const service: PlaybackService = createService();

                // Act
                await service.RestoreQueueIfNeededAsync();

                // Assert
                mediaSessionServiceMock.verify((x) => x.keepAlive(), Times.exactly(count));
            },
        );
    });

    describe('stopIfPlaying', () => {
        it('should not stop playback if there is no track playing', async () => {
            // Arrange
            const service: PlaybackService = createService();

            // Act
            await service.stopIfPlayingAsync(trackModel2);

            // Assert
            audioPlayerMock.verify((x) => x.stop(), Times.never());
        });

        it('should not play the next track if there is no track playing', async () => {
            // Arrange
            const service: PlaybackService = createService();

            // Act
            await service.stopIfPlayingAsync(trackModel2);

            // Assert
            queueMock.verify((x) => x.getNextTrack(It.isAny(), It.isAny()), Times.never());
            audioPlayerMock.verify((x) => x.playAsync(It.isAny()), Times.never());
        });

        it('should not stop playback if the given track is not playing', async () => {
            // Arrange
            const service: PlaybackService = createService();
            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            await service.enqueueAndPlayTracksAsync(trackModels);
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);

            // Act
            await service.stopIfPlayingAsync(trackModel2);

            // Assert
            audioPlayerMock.verify((x) => x.stop(), Times.never());
        });

        it('should stop playback if the given track is playing and it is the only track in the queue', async () => {
            // Arrange
            const service: PlaybackService = createService();
            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            await service.enqueueAndPlayTracksAsync([trackModel1]);
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);
            queueMock.setup((x) => x.numberOfTracks).returns(() => 1);

            // Act
            await service.stopIfPlayingAsync(trackModel1);

            // Assert
            audioPlayerMock.verify((x) => x.stop(), Times.once());
        });

        it('should play the next track if the given track is playing and it not the only track in the queue', async () => {
            // Arrange
            const service: PlaybackService = createService();
            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            await service.enqueueAndPlayTracksAsync(trackModels);
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);
            queueMock.setup((x) => x.numberOfTracks).returns(() => 4);
            queueMock.setup((x) => x.getNextTrack(It.isObjectWith<TrackModel>({ path: 'Path 1' }), It.isAny())).returns(() => trackModel2);

            // Act
            await service.stopIfPlayingAsync(trackModel1);

            // Assert
            queueMock.verify((x) => x.getNextTrack(trackModel1, It.isAny()), Times.once());
            audioPlayerMock.verify((x) => x.playAsync(trackModel2), Times.once());
        });
    });

    describe('stopPlayback', () => {
        it('should not stop the audio player if there is no current track', () => {
            // Arrange
            const service: PlaybackService = createService();

            // Act
            service.stopPlayback();

            // Assert
            audioPlayerMock.verify((x) => x.stop(), Times.never());
        });

        it('should stop the audio player, reset playing state and keep the current track', async () => {
            // Arrange
            const service: PlaybackService = createService();
            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            await service.enqueueAndPlayTracksAsync(trackModels);
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);

            // Act
            service.stopPlayback();

            // Assert
            audioPlayerMock.verify((x) => x.stop(), Times.once());
            expect(service.isPlaying).toBeFalsy();
            expect(service.canPause).toBeFalsy();
            expect(service.canResume).toBeTruthy();
            expect(service.currentTrack).toBe(trackModel1);
        });

        it('should clear media session metadata', async () => {
            // Arrange
            const service: PlaybackService = createService();
            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            await service.enqueueAndPlayTracksAsync(trackModels);
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);

            // Act
            service.stopPlayback();

            // Assert
            mediaSessionServiceMock.verify((x) => x.clearMetadata(), Times.once());
        });

        it('should raise an event that playback is stopped', async () => {
            // Arrange
            const service: PlaybackService = createService();
            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            await service.enqueueAndPlayTracksAsync(trackModels);
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);
            let playbackIsStopped: boolean = false;

            subscription.add(
                service.playbackStopped$.subscribe(() => {
                    playbackIsStopped = true;
                }),
            );

            // Act
            service.stopPlayback();

            // Assert
            expect(playbackIsStopped).toBeTruthy();
        });

        it('should resume the same track from the start when resumeAsync is called after stopPlayback', async () => {
            // Arrange
            const service: PlaybackService = createService();
            queueMock.setup((x) => x.getFirstTrack()).returns(() => trackModel1);
            await service.enqueueAndPlayTracksAsync(trackModels);
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);
            service.stopPlayback();
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);

            // Act
            await service.resumeAsync();

            // Assert
            audioPlayerMock.verify((x) => x.playAsync(trackModel1), Times.once());
        });
    });

    describe('toggleMute', () => {
        it('should apply a volume of 0 and save the volume to the settings when toggling to muted', () => {
            // Arrange
            settingsStub.volume = 0.9;
            mathExtensionsMock.setup((x) => x.clamp(0, 0, 1)).returns(() => 0);

            const service: PlaybackService = createService();

            // Act
            service.toggleMute();

            // Assert
            expect(service.volume).toEqual(0);
            audioPlayerMock.verify((x) => x.setVolume(0, It.isAny()), Times.once());
            expect(settingsStub.volume).toEqual(0);
        });

        it('should apply the volume from before muting if it is not 0 and save the volume to the settings when toggling to unmuted', () => {
            // Arrange
            settingsStub.volume = 0.9;
            mathExtensionsMock.setup((x) => x.clamp(0, 0, 1)).returns(() => 0);
            mathExtensionsMock.setup((x) => x.clamp(0.9, 0, 1)).returns(() => 0.9);

            const service: PlaybackService = createService();
            service.toggleMute();
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);

            // Act
            service.toggleMute();

            // Assert
            expect(service.volume).toEqual(0.9);
            audioPlayerMock.verify((x) => x.setVolume(0.9, It.isAny()), Times.once());
            expect(settingsStub.volume).toEqual(0.9);
        });

        it('should apply a volume of 0.5 if the volume before muting is 0 and save the volume to the settings when toggling to unmuted', () => {
            // Arrange
            settingsStub.volume = 0;
            mathExtensionsMock.setup((x) => x.clamp(0, 0, 1)).returns(() => 0);
            mathExtensionsMock.setup((x) => x.clamp(0.5, 0, 1)).returns(() => 0.5);

            const service: PlaybackService = createService();
            audioPlayerMock.reset();
            audioPlayerMock.setup((x) => x.isPaused).returns(() => false);

            // Act
            service.toggleMute();

            // Assert
            expect(service.volume).toEqual(0.5);
            audioPlayerMock.verify((x) => x.setVolume(0.5, It.isAny()), Times.once());
            expect(settingsStub.volume).toEqual(0.5);
        });
    });

    describe('when the used audio output device is removed', () => {
        it('should pause when playing, and not resume when already paused', async () => {
            // Arrange
            const service: PlaybackService = createService();
            await service.playQueuedTrackAsync(trackModel1);

            // Act
            usedDeviceRemoved.next();
            usedDeviceRemoved.next();

            // Assert
            audioPlayerMock.verify((x) => x.pause(), Times.once());
            audioPlayerMock.verify((x) => x.resumeAsync(), Times.never());
            expect(service.canPause).toBeFalsy();
            expect(service.canResume).toBeTruthy();
        });

        it('should do nothing when nothing is playing', () => {
            // Arrange
            createService();

            // Act
            usedDeviceRemoved.next();

            // Assert
            audioPlayerMock.verify((x) => x.pause(), Times.never());
        });
    });
});
