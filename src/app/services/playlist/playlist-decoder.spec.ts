import * as fs from 'fs-extra';
import * as os from 'os';
import * as path from 'path';
import { TextDecoder } from 'util';
import { DateTime } from '../../common/date-time';
import { FileAccess } from '../../common/io/file-access';
import { PlaylistDecoder } from './playlist-decoder';

describe('PlaylistDecoder', () => {
    const originalTextDecoder = global.TextDecoder;
    let folder: string;
    let song1: string;
    let song2: string;

    beforeEach(() => {
        // jsdom has no TextDecoder
        Object.assign(global, { TextDecoder });

        folder = fs.mkdtempSync(path.join(os.tmpdir(), 'dopamine-playlist-'));
        song1 = path.join(folder, 'songs', 'Café.flac');
        song2 = path.join(folder, 'songs', 'Début.flac');
    });

    afterEach(() => {
        Object.assign(global, { TextDecoder: originalTextDecoder });
        fs.removeSync(folder);
    });

    async function decodeAsync(fileName: string, content: Buffer): Promise<string[]> {
        const playlistPath: string = path.join(folder, fileName);
        fs.writeFileSync(playlistPath, content);

        return (await new PlaylistDecoder(new FileAccess(new DateTime())).decodePlaylistAsync(playlistPath)).map((x) => x.decodedPath);
    }

    describe('decodePlaylistAsync', () => {
        it('should skip comments and empty lines', async () => {
            expect(await decodeAsync('p.m3u', Buffer.from(`#EXTM3U\r\n#EXTINF:2,Song\r\n${song1}\r\n\r\n${song2}\r\n`))).toEqual([
                song1,
                song2,
            ]);
        });

        it('should decode playlists which start with a byte order mark', async () => {
            expect(await decodeAsync('p.m3u8', Buffer.from(`\uFEFF${song1}\n${song2}\n`))).toEqual([song1, song2]);
        });

        it('should decode playlists which are not UTF-8', async () => {
            expect(await decodeAsync('p.m3u', Buffer.from(`${song1}\n${song2}\n`, 'latin1'))).toEqual([song1, song2]);
        });

        it('should decode playlists which are not UTF-8 after a UTF-8 line is added', async () => {
            const content: Buffer = Buffer.concat([Buffer.from(`${song1}\n`, 'latin1'), Buffer.from(`${song2}\n`)]);

            expect(await decodeAsync('p.m3u', content)).toEqual([song1, song2]);
        });

        it('should resolve relative paths from the folder of the playlist', async () => {
            expect(await decodeAsync('p.m3u', Buffer.from(path.join('songs', 'Café.flac')))).toEqual([song1]);
        });

        it('should decode playlists with an uppercase file extension', async () => {
            expect(await decodeAsync('P.M3U', Buffer.from(song1))).toEqual([song1]);
        });

        it('should ignore files which are not playlists', async () => {
            expect(await decodeAsync('p.txt', Buffer.from(song1))).toEqual([]);
        });
    });
});
