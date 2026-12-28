import { IMock, It, Mock, Times } from 'typemoq';
import { PlaylistDownloader } from './playlist-downloader';
import { PlaylistResolver } from './playlist-resolver';

describe('PlaylistResolver', () => {
    let downloaderMock: IMock<PlaylistDownloader>;
    let resolver: PlaylistResolver;

    beforeEach(() => {
        downloaderMock = Mock.ofType<PlaylistDownloader>();
        resolver = new PlaylistResolver(downloaderMock.object);
    });

    function setupPlaylist(content: string): void {
        downloaderMock.setup((x) => x.downloadAsync(It.isAnyString())).returns(() => Promise.resolve(content));
    }

    it('should return a stream URL as is, without downloading it', async () => {
        const result = await resolver.resolveStreamUrlsAsync(' http://host/stream ');

        expect(result).toEqual(['http://host/stream']);
        downloaderMock.verify((x) => x.downloadAsync(It.isAnyString()), Times.never());
    });

    it('should read all files of a .pls playlist in order', async () => {
        setupPlaylist('[playlist]\r\nNumberOfEntries=2\r\nFile1=http://one/a\r\nTitle1=A\r\nfile2 = http://two/b\r\n');

        const result = await resolver.resolveStreamUrlsAsync('https://host/radio.PLS?x=1');

        expect(result).toEqual(['http://one/a', 'http://two/b']);
    });

    it('should read an .m3u playlist, skipping comments, blank lines and duplicates', async () => {
        setupPlaylist('#EXTM3U\n#EXTINF:-1,A\nhttp://one/a\n\nlive/b\nhttp://one/a\n');

        const result = await resolver.resolveStreamUrlsAsync('http://host/dir/radio.m3u');

        expect(result).toEqual(['http://one/a', 'http://host/dir/live/b']);
    });

    it('should return the playlist URL for an HLS playlist', async () => {
        setupPlaylist('#EXTM3U\n#EXT-X-TARGETDURATION:6\nsegment1.ts\n');

        const result = await resolver.resolveStreamUrlsAsync('http://host/radio.m3u');

        expect(result).toEqual(['http://host/radio.m3u']);
    });

    it.each(['', '[playlist]\nNumberOfEntries=0', '<html>\n</html>', '[playlist]\nFile1=file:///etc/passwd'])(
        'should fail on a .pls playlist without streams: %j',
        async (content) => {
            setupPlaylist(content);

            await expect(resolver.resolveStreamUrlsAsync('http://host/radio.pls')).rejects.toThrow('No streams found');
        },
    );

    it('should fail on an empty .m3u playlist', async () => {
        setupPlaylist('#EXTM3U\n');

        await expect(resolver.resolveStreamUrlsAsync('http://host/radio.m3u')).rejects.toThrow('No streams found');
    });

    it.each(['', 'not a url', 'file:///music/radio.pls'])('should fail on an invalid URL: %j', async (url) => {
        await expect(resolver.resolveStreamUrlsAsync(url)).rejects.toThrow('not a valid');
    });
});
