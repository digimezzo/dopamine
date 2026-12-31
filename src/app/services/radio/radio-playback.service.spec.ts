import { RadioStationService } from './radio-station.service';
import { RadioStation } from '../../data/entities/radio-station';
import { Subject } from 'rxjs';
import { IMock, It, Mock, Times } from 'typemoq';
import { NgZone } from '@angular/core';
import { Logger } from '../../common/logger';
import { RadioPlayer, RadioPlayerStatus } from '../playback/audio-player/radio-player';
import { IcyMetadataReader } from './icy-metadata-reader';
import { PlaylistResolver } from './playlist-resolver';
import { RadioPlaybackService } from './radio-playback.service';
import { RadioBrowserClient } from './radio-browser-client';
import { ListeningTimeRecorder } from './listening-time-recorder';

describe('RadioPlaybackService', () => {
    const station = new RadioStation('Station', 'http://host/a.pls');

    let playerMock: IMock<RadioPlayer>;
    let resolverMock: IMock<PlaylistResolver>;
    let readerMock: IMock<IcyMetadataReader>;
    let playerStatus: Subject<RadioPlayerStatus>;
    let service: RadioPlaybackService;
    let clickMock: IMock<RadioBrowserClient>;
    let stationsMock: IMock<RadioStationService>;
    let titles: Subject<string>;
    let recorderMock: IMock<ListeningTimeRecorder>;

    beforeEach(() => {
        playerMock = Mock.ofType<RadioPlayer>();
        playerStatus = new Subject();
        playerMock.setup((x) => x.status$).returns(() => playerStatus);
        playerMock.setup((x) => x.streamUrl).returns(() => 'http://one');
        readerMock = Mock.ofType<IcyMetadataReader>();
        titles = new Subject();
        clickMock = Mock.ofType<RadioBrowserClient>();
        stationsMock = Mock.ofType<RadioStationService>();
        recorderMock = Mock.ofType<ListeningTimeRecorder>();
        stationsMock.setup((x) => x.markAsPlayed(It.isAny())).returns(() => 7);
        readerMock.setup((x) => x.title$).returns(() => titles);
        resolverMock = Mock.ofType<PlaylistResolver>();
        service = new RadioPlaybackService(
            playerMock.object,
            resolverMock.object,
            readerMock.object,
            Mock.ofType<Logger>().object,
            {
                run: (action: () => void) => action(),
            } as NgZone,
            clickMock.object,
            stationsMock.object,
            recorderMock.object,
        );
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

    it('should count listening time only while playing', async () => {
        setupStreams(Promise.resolve(['http://one']));
        await service.playAsync(station);
        recorderMock.reset();

        playerStatus.next('playing');

        recorderMock.verify((x) => x.start(7), Times.once());
        recorderMock.verify((x) => x.stop(), Times.never());

        playerStatus.next('connecting');

        recorderMock.verify((x) => x.stop(), Times.once());
    });

    it('should read titles only while playing', () => {
        playerStatus.next('playing');

        readerMock.verify((x) => x.start('http://one'), Times.once());
        readerMock.reset();

        playerStatus.next('stopped');

        readerMock.verify((x) => x.stop(), Times.once());
        readerMock.verify((x) => x.start(It.isAny()), Times.never());
    });

    it('should keep the earlier titles, and clear them for another station', async () => {
        setupStreams(Promise.resolve(['http://one']));
        await service.playAsync(station);

        titles.next('A - One');
        titles.next('B - Two');
        titles.next('');
        titles.next('B - Two');

        expect(service.currentTitle?.title).toEqual('Two');
        expect(service.recentTitles.map((x) => x.rawTitle)).toEqual(['A - One']);

        titles.next('');

        expect(service.currentTitle).toBeUndefined();
        expect(service.recentTitles.map((x) => x.rawTitle)).toEqual(['B - Two', 'A - One']);

        void service.playAsync(new RadioStation('Other', 'http://host/b'));

        expect(service.recentTitles).toEqual([]);
    });

    it('should report a click only for a Radio Browser station', async () => {
        setupStreams(Promise.resolve(['http://one']));

        await service.playAsync(station);
        await service.playAsync({ ...station, radioBrowserUuid: 'id' });

        clickMock.verify((x) => x.reportClickAsync(It.isAny()), Times.once());
    });

    it('should remember a station once it plays, and not again after reconnecting', async () => {
        setupStreams(Promise.resolve(['http://one']));
        await service.playAsync(station);

        playerStatus.next('playing');
        playerStatus.next('connecting');
        playerStatus.next('playing');

        stationsMock.verify((x) => x.markAsPlayed(station), Times.once());
    });
});
