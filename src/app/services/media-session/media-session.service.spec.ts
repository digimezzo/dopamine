import { IMock, It, Mock, Times } from 'typemoq';
import { MediaSessionService } from './media-session.service';
import { MediaSessionProxy } from '../../common/io/media-session-proxy';
import { PlaybackInformationFactory } from '../playback-information/playback-information.factory';
import { TranslatorServiceBase } from '../translator/translator.service.base';
import { DateTime } from '../../common/date-time';
import { TrackModel } from '../track/track-model';
import { Track } from '../../data/entities/track';
import { PlaybackInformation } from '../playback-information/playback-information';

describe('MediaSessionService', () => {
    let playbackInformationFactoryMock: IMock<PlaybackInformationFactory>;
    let mediaSessionProxyMock: IMock<MediaSessionProxy>;

    beforeEach(() => {
        playbackInformationFactoryMock = Mock.ofType<PlaybackInformationFactory>();
        mediaSessionProxyMock = Mock.ofType<MediaSessionProxy>();
    });

    function createService(): MediaSessionService {
        return new MediaSessionService(playbackInformationFactoryMock.object, mediaSessionProxyMock.object);
    }

    describe('constructor', () => {
        it('should create', () => {
            // Arrange

            // Act
            const service: MediaSessionService = createService();

            // Assert
            expect(service).toBeDefined();
        });
    });

    describe('keepAlive', () => {
        it('should keep the media session alive', () => {
            // Arrange
            const service: MediaSessionService = createService();

            // Act
            service.keepAlive();

            // Assert
            mediaSessionProxyMock.verify((x) => x.keepAliveAsync(), Times.once());
        });
    });

    describe('initialize', () => {
        describe('settings.enableMultimediaKeys is true', () => {
            it('should set all multimedia keys handlers', () => {
                // Arrange
                const service: MediaSessionService = createService();

                // Act
                service.initialize();

                // Assert
                mediaSessionProxyMock.verify((x) => x.setActionHandler('play', It.isAny()), Times.once());
                mediaSessionProxyMock.verify((x) => x.setActionHandler('pause', It.isAny()), Times.once());
                mediaSessionProxyMock.verify((x) => x.setActionHandler('previoustrack', It.isAny()), Times.once());
                mediaSessionProxyMock.verify((x) => x.setActionHandler('nexttrack', It.isAny()), Times.once());
            });
        });
    });

    describe('updatePlaybackState', () => {
        it.each([true, false])('should publish the timeline with playing=%s', (isPlaying: boolean) => {
            createService().updatePlaybackState(240, 42.5, 1.25, isPlaying);

            mediaSessionProxyMock.verify((x) => x.setPlaybackState(isPlaying ? 'playing' : 'paused'), Times.once());
            mediaSessionProxyMock.verify((x) => x.setPositionState({ duration: 240, position: 42.5, playbackRate: 1.25 }), Times.once());
        });

        it.each([-1, 250])('should clamp position %s to the track duration', (position: number) => {
            createService().updatePlaybackState(240, position, 1, true);

            mediaSessionProxyMock.verify((x) => x.setPositionState({
                duration: 240, position: position < 0 ? 0 : 240, playbackRate: 1,
            }), Times.once());
        });

        it.each([
            [0, 0, 1], [-1, 0, 1], [NaN, 0, 1], [Infinity, 0, 1],
            [240, NaN, 1], [240, Infinity, 1], [240, 0, 0], [240, 0, NaN], [240, 0, Infinity],
        ])('should clear invalid timeline values (%s, %s, %s)', (duration: number, position: number, rate: number) => {
            createService().updatePlaybackState(duration, position, rate, true);

            mediaSessionProxyMock.verify((x) => x.setPositionState(), Times.once());
        });
    });

    describe('clearMetadata', () => {
        it('should clear playback state and timeline along with metadata', () => {
            createService().clearMetadata();

            mediaSessionProxyMock.verify((x) => x.setPlaybackState('none'), Times.once());
            mediaSessionProxyMock.verify((x) => x.setPositionState(), Times.once());
            mediaSessionProxyMock.verify((x) => x.clearMetadata(), Times.once());
        });
    });

    describe('setMetadataAsync', () => {
        it('should set metadata', async () => {
            // Arrange
            const service: MediaSessionService = createService();
            const translatorServiceMock: IMock<TranslatorServiceBase> = Mock.ofType<TranslatorServiceBase>();
            const dateTimeMock: IMock<DateTime> = Mock.ofType<DateTime>();
            let settingsMock: any = {};

            const track: Track = new Track('path1');
            track.trackTitle = 'title1';
            track.artists = 'artist1';
            track.albumTitle = 'album1';
            const trackModel: TrackModel = new TrackModel(track, dateTimeMock.object, translatorServiceMock.object, settingsMock);

            const playbackInformation: PlaybackInformation = new PlaybackInformation(trackModel, 'image1');

            playbackInformationFactoryMock.setup((x) => x.createAsync(trackModel)).returns(() => Promise.resolve(playbackInformation));

            // Act
            await service.setMetadataAsync(trackModel);

            // Assert
            mediaSessionProxyMock.verify((x) => x.setMetadata('title1', 'artist1', 'album1', 'image1'), Times.once());
        });

        it.each([
            ['another track started', (service: MediaSessionService, track: TrackModel) => void service.setMetadataAsync(track), 1],
            ['playback stopped', (service: MediaSessionService) => service.clearMetadata(), 0],
        ])('should ignore a track if %s while its information was loading', async (_, act, expectedCount) => {
            // Arrange
            const service: MediaSessionService = createService();
            const slowTrack = { path: 'slow' } as TrackModel;
            const newTrack = { path: 'new' } as TrackModel;
            let finishLoading: (x: PlaybackInformation) => void = () => {};
            playbackInformationFactoryMock
                .setup((x) => x.createAsync(slowTrack))
                .returns(() => new Promise((resolve) => (finishLoading = resolve)));
            playbackInformationFactoryMock
                .setup((x) => x.createAsync(newTrack))
                .returns(() => Promise.resolve(new PlaybackInformation(newTrack, 'new image')));

            // Act
            const slowRequest: Promise<void> = service.setMetadataAsync(slowTrack);
            act(service, newTrack);
            await Promise.resolve();
            finishLoading(new PlaybackInformation(slowTrack, 'slow image'));
            await slowRequest;

            // Assert
            mediaSessionProxyMock.verify((x) => x.setMetadata(It.isAny(), It.isAny(), It.isAny(), 'slow image'), Times.never());
            mediaSessionProxyMock.verify((x) => x.setMetadata(It.isAny(), It.isAny(), It.isAny(), 'new image'), Times.exactly(expectedCount));
        });
    });
});
