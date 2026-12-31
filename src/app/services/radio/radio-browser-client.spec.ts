import { EventEmitter } from 'events';
import { Mock } from 'typemoq';
import { Logger } from '../../common/logger';
import { NodeHttp } from './node-http';
import { RadioBrowserClient } from './radio-browser-client';

describe('RadioBrowserClient', () => {
    let requestedUrls: string[];
    let userAgents: string[];
    // The status and body to answer with, per URL
    let answer: (url: string) => [number, string];
    let client: RadioBrowserClient;

    const serverList = JSON.stringify([{ name: 'de1.api.radio-browser.info' }, { name: 'de1.api.radio-browser.info' }]);

    beforeEach(() => {
        requestedUrls = [];
        userAgents = [];

        const get = (url: string, options: { headers: Record<string, string> }, callback: (response: unknown) => void) => {
            requestedUrls.push(url);
            userAgents.push(options.headers['User-Agent']);
            const request = Object.assign(new EventEmitter(), {
                destroy: (e: Error) => request.emit('error', e),
            });
            const [status, body] = answer(url);

            process.nextTick(() => {
                const response = Object.assign(new EventEmitter(), { statusCode: status });
                callback(response);
                response.emit('data', Buffer.from(body));
                response.emit('end');
                request.emit('close');
            });

            return request;
        };

        const nodeHttp = { getModule: () => ({ get }) } as unknown as NodeHttp;
        client = new RadioBrowserClient(nodeHttp, Mock.ofType<Logger>().object);
    });

    it('should search on a server from the list, with the given filters', async () => {
        answer = (url) => [200, url.endsWith('/json/servers') ? serverList : '[{"name":"Jazz FM"}]'];

        const stations = await client.searchAsync({ tag: 'jazz', countryCode: 'BE', minimumBitrate: 128, name: '' });

        expect(stations[0].name).toEqual('Jazz FM');
        const url = new URL(requestedUrls[1]);
        expect(url.host).toEqual('de1.api.radio-browser.info');
        expect(url.searchParams.get('tag')).toEqual('jazz');
        expect(url.searchParams.get('countrycode')).toEqual('BE');
        expect(url.searchParams.get('bitrateMin')).toEqual('128');
        expect(url.searchParams.has('name')).toBeFalsy();
        expect(userAgents[1]).toMatch(/^Dopamine\/\d/);
    });

    it('should use a fallback server when the list cannot be retrieved', async () => {
        answer = (url) => (url.endsWith('/json/servers') ? [500, ''] : [200, '[]']);

        await client.searchAsync({});

        expect(requestedUrls[1]).toMatch(/^https:\/\/(de1|fi1)\.api\.radio-browser\.info\//);
    });

    it('should try the next server when one fails', async () => {
        answer = (url) => (url.endsWith('/json/servers') || url.startsWith('https://de1') ? [503, ''] : [200, '[]']);
        jest.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(1);

        await expect(client.searchAsync({})).resolves.toEqual([]);

        expect(requestedUrls.length).toEqual(3);
        jest.restoreAllMocks();
    });

    it('should throw when no server answers a search, but not when reporting a click', async () => {
        answer = () => [503, ''];

        await expect(client.searchAsync({})).rejects.toThrow('503');
        await expect(client.reportClickAsync('abc')).resolves.toBeUndefined();
        expect(requestedUrls.some((x) => x.endsWith('/json/url/abc'))).toBeTruthy();
    });
});
