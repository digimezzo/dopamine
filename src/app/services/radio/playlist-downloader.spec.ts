import { ReadableStream } from 'stream/web';
import { TextDecoder, TextEncoder } from 'util';
import { PlaylistDownloader } from './playlist-downloader';

describe('PlaylistDownloader', () => {
    const originalFetch = global.fetch;
    const originalTextDecoder = global.TextDecoder;

    beforeAll(() => {
        // Not available in the jsdom test environment
        global.TextDecoder = TextDecoder as typeof global.TextDecoder;
    });

    afterAll(() => {
        global.fetch = originalFetch;
        global.TextDecoder = originalTextDecoder;
    });

    function setupResponse(ok: boolean, content: string): void {
        const body = new ReadableStream({
            start(controller): void {
                controller.enqueue(new TextEncoder().encode(content));
                controller.close();
            },
        });

        global.fetch = jest.fn().mockResolvedValue({ ok, status: ok ? 200 : 404, body });
    }

    it('should return the content of the playlist', async () => {
        setupResponse(true, 'http://one/a');

        await expect(new PlaylistDownloader().downloadAsync('http://host/a.m3u')).resolves.toEqual('http://one/a');
    });

    it('should fail when the server returns an error', async () => {
        setupResponse(false, '');

        await expect(new PlaylistDownloader().downloadAsync('http://host/a.m3u')).rejects.toThrow('404');
    });

    it('should fail when the playlist is too large', async () => {
        setupResponse(true, 'a'.repeat(64 * 1024 + 1));

        await expect(new PlaylistDownloader().downloadAsync('http://host/a.m3u')).rejects.toThrow('too large');
    });
});
