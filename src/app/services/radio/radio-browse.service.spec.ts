import { IMock, It, Mock } from 'typemoq';
import { RadioStationService } from './radio-station.service';
import { RadioBrowseService } from './radio-browse.service';
import { RadioBrowserClient } from './radio-browser-client';
import { RadioBrowserStation } from './radio-browser-station';

describe('RadioBrowseService', () => {
    let clientMock: IMock<RadioBrowserClient>;

    function result(url: string, resolved: string): RadioBrowserStation {
        return {
            stationuuid: 'id',
            name: ' Name ',
            url,
            url_resolved: resolved,
            tags: 'jazz,blues',
            countrycode: 'BE',
            codec: 'MP3',
            bitrate: 128,
            homepage: '',
            favicon: 'https://host/logo.png',
        };
    }

    beforeEach(() => {
        clientMock = Mock.ofType<RadioBrowserClient>();
    });

    it('should turn results into stations, without SomaFM', async () => {
        clientMock
            .setup((x) => x.searchAsync(It.isAny()))
            .returns(() =>
                Promise.resolve([
                    result('http://host/a.pls', 'http://host/stream'),
                    result('http://host/listen.asx', 'http://host/stream2'),
                    result('http://ice1.somafm.com/groovesalad', ''),
                ]),
            );

        const page = await new RadioBrowseService(clientMock.object, Mock.ofType<RadioStationService>().object).searchAsync({}, 0);

        expect(page.stations.map((x) => x.sourceUrl)).toEqual(['http://host/a.pls', 'http://host/stream2']);
        expect(page.stations[0].name).toEqual('Name');
        expect(page.stations[0].genre).toEqual('jazz, blues');
        expect(page.stations[0].radioBrowserUuid).toEqual('id');
        expect(page.hasMore).toBeFalsy();
        expect(page.stations[0].imageUrl).toEqual('https://host/logo.png');
    });
});
