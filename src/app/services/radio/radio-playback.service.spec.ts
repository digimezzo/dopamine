import { RadioStation } from '../../data/entities/radio-station';
import { Subject } from 'rxjs';
import { IMock, It, Mock, Times } from 'typemoq';
import { Logger } from '../../common/logger';
import { RadioPlayer, RadioPlayerStatus } from '../playback/audio-player/radio-player';
import { IcyMetadataReader } from './icy-metadata-reader';
import { PlaylistResolver } from './playlist-resolver';
import { RadioPlaybackService } from './radio-playback.service';

describe('RadioPlaybackService', () => {
    const station = new RadioStation('Station', 'http://host/a.pls');

    let playerMock: IMock<RadioPlayer>;
    let resolverMock: IMock<PlaylistResolver>;
    let readerMock: IMock<IcyMetadataReader>;
    let playerStatus: Subject<RadioPlayerStatus>;
    let service: RadioPlaybackService;

    beforeEach(() => {
        playerMock = Mock.ofType<RadioPlayer>();
        playerStatus = new Subject();
        playerMock.setup((x) => x.status$).returns(() => playerStatus);
        playerMock.setup((x) => x.streamUrl).returns(() => 'http://one');
        readerMock = Mock.ofType<IcyMetadataReader>();
        readerMock.setup((x) => x.title$).returns(() => new Subject<string>());
        resolverMock = Mock.ofType<PlaylistResolver>();
        service = new RadioPlaybackService(playerMock.object, resolverMock.object, readerMock.object, Mock.ofType<Logger>().object);
    });

    function setupStreams(result: Promise<string[]>): void {
        resolverMock.setup((x) => x.resolveStreamUrlsAsync(station.sourceUrl)).returns(() => result);
    }

    it('should play the streams of the station', async () => {
        setupStreams(Promise.resolve(['http://one']));

        await service.playAsync(station);

        expect(service.currentStation).toBe(station);
        playerMock.verify((x) => x.playAsync(It.isValue(['http://one'])), Times.once());
    });

    it('should fail when the streams cannot be found', async () => {
        setupStreams(Promise.reject(new Error('404')));

        await service.playAsync(station);

        expect(service.status).toEqual('failed');
    });

    it('should not play when stopped while getting the streams', async () => {
        setupStreams(Promise.resolve(['http://one']));

        const playing = service.playAsync(station);
        service.stop();
        await playing;

        playerMock.verify((x) => x.playAsync(It.isAny()), Times.never());
    });

    it('should read titles only while playing', () => {
        playerStatus.next('playing');

        readerMock.verify((x) => x.start('http://one'), Times.once());
        readerMock.reset();

        playerStatus.next('stopped');

        readerMock.verify((x) => x.stop(), Times.once());
        readerMock.verify((x) => x.start(It.isAny()), Times.never());
    });
});
