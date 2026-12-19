import { IMock, It, Mock, Times } from 'typemoq';
import { MediaSessionService } from './media-session.service';
import { MediaSessionProxy } from '../../common/io/media-session-proxy';
import { PlaybackInformationFactory } from '../playback-information/playback-information.factory';
import { TranslatorServiceBase } from '../translator/translator.service.base';
import { DateTime } from '../../common/date-time';
import { TrackModel } from '../track/track-model';
import { Track } from '../../data/entities/track';
import { PlaybackInformation } from '../playback-information/playback-information';
import { FileAccessBase } from '../../common/io/file-access.base';
import { Logger } from '../../common/logger';
import { MockCreator } from '../../testing/mock-creator';

describe('MediaSessionService', () => {
    let playbackInformationFactoryMock: IMock<PlaybackInformationFactory>;
    let mediaSessionProxyMock: IMock<MediaSessionProxy>;
    let fileAccessMock: IMock<FileAccessBase>;
    let loggerMock: IMock<Logger>;
    const createObjectURL = jest.fn();
    const revokeObjectURL = jest.fn();
    const originalCreateObjectURL = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const originalRevokeObjectURL = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');

    beforeEach(() => {
        playbackInformationFactoryMock = Mock.ofType<PlaybackInformationFactory>();
        mediaSessionProxyMock = Mock.ofType<MediaSessionProxy>();
        fileAccessMock = Mock.ofType<FileAccessBase>();
        loggerMock = Mock.ofType<Logger>();
        createObjectURL.mockReset().mockReturnValue('blob:artwork');
        revokeObjectURL.mockReset();
        Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL });
        Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeObjectURL });
    });

    afterAll(() => {
        if (originalCreateObjectURL) {
            Object.defineProperty(URL, 'createObjectURL', originalCreateObjectURL);
        } else {
            Reflect.deleteProperty(URL, 'createObjectURL');
        }
        if (originalRevokeObjectURL) {
            Object.defineProperty(URL, 'revokeObjectURL', originalRevokeObjectURL);
        } else {
            Reflect.deleteProperty(URL, 'revokeObjectURL');
        }
    });

    function createService(): MediaSessionService {
        return new MediaSessionService(
            playbackInformationFactoryMock.object, mediaSessionProxyMock.object, fileAccessMock.object, loggerMock.object,
        );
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
            const settingsMock: any = {};

            const track: Track = new Track('path1');
            track.trackTitle = 'title1';
            track.artists = 'artist1';
            track.albumTitle = 'album1';
            const trackModel: TrackModel = new TrackModel(track, dateTimeMock.object, translatorServiceMock.object, settingsMock);

            const playbackInformation: PlaybackInformation = new PlaybackInformation(trackModel, 'data:image/jpeg;base64,AQID');

            playbackInformationFactoryMock.setup((x) => x.createAsync(trackModel)).returns(() => Promise.resolve(playbackInformation));

            // Act
            await service.setMetadataAsync(trackModel);

            // Assert
            mediaSessionProxyMock.verify((x) => x.setMetadata('title1', 'artist1', 'album1', 'blob:artwork'), Times.once());
            expect(createObjectURL).toHaveBeenCalledWith(expect.objectContaining({ type: 'image/jpeg', size: 3 }));
        });

        it('should publish cached file artwork as a blob and revoke it when replaced or cleared', async () => {
            const service = createService();
            const track = MockCreator.createTrackModelWithAlbumKey('path1', 'album1');
            playbackInformationFactoryMock.setup((x) => x.createAsync(track))
                .returns(() => Promise.resolve(new PlaybackInformation(track, 'file:///C:\\cache\\cover #1.jpg')));
            fileAccessMock.setup((x) => x.getFileContentAsBufferAsync('C:\\cache\\cover #1.jpg'))
                .returns(() => Promise.resolve(Buffer.from([1, 2, 3])));
            createObjectURL.mockReturnValueOnce('blob:first').mockReturnValueOnce('blob:second');

            await service.setMetadataAsync(track);
            await service.setMetadataAsync(track);
            service.clearMetadata();

            fileAccessMock.verify((x) => x.getFileContentAsBufferAsync('C:\\cache\\cover #1.jpg'), Times.exactly(2));
            expect(createObjectURL).toHaveBeenCalledWith(expect.objectContaining({ type: 'image/jpeg', size: 3 }));
            expect(revokeObjectURL.mock.calls).toEqual([['blob:first'], ['blob:second']]);
        });

        it('should publish large embedded artwork using a short blob URL', async () => {
            const service = createService();
            const track = MockCreator.createTrackModelWithAlbumKey('path1', 'album1');
            const image = Buffer.alloc(1600000, 1);
            const imageUrl = `data:image/jpeg;base64,${image.toString('base64')}`;
            expect(imageUrl.length).toBeGreaterThan(2 * 1024 * 1024);
            playbackInformationFactoryMock.setup((x) => x.createAsync(track))
                .returns(() => Promise.resolve(new PlaybackInformation(track, imageUrl)));

            await service.setMetadataAsync(track);

            expect(createObjectURL).toHaveBeenCalledWith(expect.objectContaining({ type: 'image/jpeg', size: image.length }));
            mediaSessionProxyMock.verify((x) => x.setMetadata(It.isAny(), It.isAny(), It.isAny(), 'blob:artwork'), Times.once());
        });

        it('should ignore artwork that finishes loading after a newer track', async () => {
            const service = createService();
            const first = MockCreator.createTrackModelWithAlbumKey('first', 'album1');
            const second = MockCreator.createTrackModelWithAlbumKey('second', 'album2');
            let finishFirst!: (value: PlaybackInformation) => void;
            playbackInformationFactoryMock.setup((x) => x.createAsync(first))
                .returns(() => new Promise<PlaybackInformation>((resolve) => { finishFirst = resolve; }));
            playbackInformationFactoryMock.setup((x) => x.createAsync(second))
                .returns(() => Promise.resolve(new PlaybackInformation(second, 'data:image/jpeg;base64,Ag==')));

            const firstUpdate = service.setMetadataAsync(first);
            await service.setMetadataAsync(second);
            finishFirst(new PlaybackInformation(first, 'data:image/jpeg;base64,AQ=='));
            await firstUpdate;

            expect(createObjectURL).toHaveBeenCalledTimes(1);
            mediaSessionProxyMock.verify((x) => x.setMetadata(It.isAny(), It.isAny(), It.isAny(), It.isAny()), Times.once());
        });

        it('should not restore metadata when artwork finishes loading after playback stops', async () => {
            const service = createService();
            const track = MockCreator.createTrackModelWithAlbumKey('path1', 'album1');
            let finishRead!: (value: Buffer) => void;
            playbackInformationFactoryMock.setup((x) => x.createAsync(track))
                .returns(() => Promise.resolve(new PlaybackInformation(track, 'file:///cached.jpg')));
            fileAccessMock.setup((x) => x.getFileContentAsBufferAsync('cached.jpg'))
                .returns(() => new Promise<Buffer>((resolve) => { finishRead = resolve; }));

            const update = service.setMetadataAsync(track);
            await Promise.resolve();
            service.clearMetadata();
            finishRead(Buffer.from([1]));
            await update;

            expect(createObjectURL).not.toHaveBeenCalled();
            mediaSessionProxyMock.verify((x) => x.setMetadata(It.isAny(), It.isAny(), It.isAny(), It.isAny()), Times.never());
        });

        it('should log artwork failures and publish metadata without artwork', async () => {
            const service = createService();
            const track = MockCreator.createTrackModelWithAlbumKey('path1', 'album1');
            const error = new Error('read failed');
            playbackInformationFactoryMock.setup((x) => x.createAsync(track))
                .returns(() => Promise.resolve(new PlaybackInformation(track, 'file:///cached.jpg')));
            fileAccessMock.setup((x) => x.getFileContentAsBufferAsync('cached.jpg')).returns(() => Promise.reject(error));

            await service.setMetadataAsync(track);

            loggerMock.verify((x) => x.error(error, It.isAnyString(), 'MediaSessionService', 'setMetadataAsync'), Times.once());
            mediaSessionProxyMock.verify((x) => x.setMetadata(It.isAny(), It.isAny(), It.isAny(), undefined), Times.once());
        });
    });
});
