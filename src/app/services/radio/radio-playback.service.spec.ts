import { RadioStation } from '../../data/entities/radio-station';
import { Subject } from 'rxjs';
import { IMock, It, Mock, Times } from 'typemoq';
import { Logger } from '../../common/logger';
import { RadioPlayer, RadioPlayerStatus } from '../playback/audio-player/radio-player';
import { PlaylistResolver } from './playlist-resolver';
import { RadioPlaybackService } from './radio-playback.service';

describe('RadioPlaybackService', () => {
    const station = new RadioStation('Station', 'http://host/a.pls');

    let playerMock: IMock<RadioPlayer>;
    let resolverMock: IMock<PlaylistResolver>;
    let service: RadioPlaybackService;

    beforeEach(() => {
        playerMock = Mock.ofType<RadioPlayer>();
        playerMock.setup((x) => x.status$).returns(() => new Subject<RadioPlayerStatus>());
        resolverMock = Mock.ofType<PlaylistResolver>();
        service = new RadioPlaybackService(playerMock.object, resolverMock.object, Mock.ofType<Logger>().object);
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
});
