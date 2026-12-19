import { HttpClient, HttpHeaders } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { LrcLibApi, LrcLibRecord } from './lrclib.api';

describe('LrcLibApi', () => {
    describe('normalize and similarity border cases', () => {
        it('should strip Spanish diacritics and bracketed tags while matching ASCII queries', () => {
            expect(LrcLibApi.normalize('De Música Ligera (Remaster 2007)')).toEqual('de musica ligera');
            expect(LrcLibApi.similarity('De Musica Ligera (Remaster)', 'De Música Ligera')).toEqual(1);
        });

        it('should preserve Japanese dakuten and strip fullwidth brackets', () => {
            expect(LrcLibApi.normalize('アイドル（Official Music Video）')).toEqual('アイドル');
            expect(LrcLibApi.similarity('アイドル（Official Video）', 'アイドル')).toEqual(1);
        });

        it('should preserve Korean Hangul and Cyrillic scripts', () => {
            expect(LrcLibApi.normalize('봄날 [Spring Day]')).toEqual('봄날');
            expect(LrcLibApi.similarity('봄날', '봄날 (Live)')).toEqual(1);
            expect(LrcLibApi.normalize('Группа крови (2012)')).toEqual('группа крови');
            expect(LrcLibApi.similarity('Кино', 'КИНО')).toEqual(1);
        });

        it('should fold Turkish, German, and French special Latin characters', () => {
            expect(LrcLibApi.normalize('İstanbul Işık')).toEqual('istanbul isik');
            expect(LrcLibApi.normalize('Große Straße')).toEqual('grosse strasse');
            expect(LrcLibApi.normalize('Cœur de Pirate')).toEqual('coeur de pirate');
        });

        it('should fall back when the entire title is inside brackets and handle 1-char CJK titles', () => {
            expect(LrcLibApi.normalize('(Everything I Do)')).toEqual('everything i do');
            expect(LrcLibApi.similarity('光', '光')).toEqual(1);
            expect(LrcLibApi.similarity('光', '光 (Remix)')).toEqual(1);
            expect(LrcLibApi.similarity('光', '闇')).toEqual(0);
        });
    });

    describe('getLyricsAsync', () => {
        it('should return synced lyrics on exact /api/get match with Lrclib-Client header and encoded params', async () => {
            const get = jest.fn().mockReturnValue(
                of<LrcLibRecord>({
                    id: 1,
                    trackName: 'Corazón & Más + 100% #1',
                    artistName: 'AC/DC & Beyoncé',
                    syncedLyrics: '[00:10.00]Hola mundo',
                    plainLyrics: 'Hola mundo',
                }),
            );
            const api = new LrcLibApi({ get } as unknown as HttpClient);

            const lyrics = await api.getLyricsAsync('AC/DC & Beyoncé', 'Corazón & Más + 100% #1', 'Álbum #1', 213.4);

            expect(lyrics.sourceName).toEqual('LRCLIB');
            expect(lyrics.isSynced).toBe(true);
            expect(lyrics.text).toEqual('[00:10.00]Hola mundo');
            expect(get).toHaveBeenCalledTimes(1);

            const [calledUrl, options] = get.mock.calls[0] as [string, { headers: HttpHeaders }];
            expect(calledUrl).toContain('https://lrclib.net/api/get?');
            expect(calledUrl).toContain('track_name=Coraz%C3%B3n+%26+M%C3%A1s+%2B+100%25+%231');
            expect(calledUrl).toContain('artist_name=AC%2FDC+%26+Beyonc%C3%A9');
            expect(calledUrl).toContain('album_name=%C3%81lbum+%231');
            expect(calledUrl).toContain('duration=213');
            expect(options.headers.get('Lrclib-Client')).toContain('Dopamine');
        });

        it('should fall back to probabilistic /api/search when /api/get returns 404', async () => {
            const get = jest.fn((url: string) => {
                if (url.startsWith('https://lrclib.net/api/get?')) {
                    return throwError({ status: 404 });
                }
                if (url.startsWith('https://lrclib.net/api/search?')) {
                    return of<LrcLibRecord[]>([
                        { id: 1, trackName: 'Unrelated Song', artistName: 'Other Artist', plainLyrics: 'nope' },
                        {
                            id: 2,
                            trackName: 'De Música Ligera',
                            artistName: 'Soda Stereo',
                            albumName: 'Canción Animal',
                            duration: 213,
                            syncedLyrics: '[00:12.00]Ella durmió al calor de las masas',
                        },
                    ]);
                }
                return of([]);
            });
            const api = new LrcLibApi({ get } as unknown as HttpClient);

            const lyrics = await api.getLyricsAsync('Soda Stereo', 'De Musica Ligera (Remaster)', 'Cancion Animal', 214);

            expect(lyrics.sourceName).toEqual('LRCLIB');
            expect(lyrics.isSynced).toBe(true);
            expect(lyrics.text).toEqual('[00:12.00]Ella durmió al calor de las masas');
        });

        it('should fall back to q= search when structured search returns empty array', async () => {
            const get = jest.fn((url: string) => {
                if (url.startsWith('https://lrclib.net/api/get?')) {
                    return throwError({ status: 404 });
                }
                if (url.includes('track_name=')) {
                    return of<LrcLibRecord[]>([]);
                }
                if (url.includes('q=')) {
                    return of<LrcLibRecord[]>([
                        {
                            id: 3,
                            trackName: 'アイドル',
                            artistName: 'YOASOBI',
                            syncedLyrics: '[00:01.00]無敵の笑顔で荒らすメディア',
                        },
                    ]);
                }
                return of([]);
            });
            const api = new LrcLibApi({ get } as unknown as HttpClient);

            const lyrics = await api.getLyricsAsync('YOASOBI', 'アイドル（Official Video）');

            expect(lyrics.isSynced).toBe(true);
            expect(lyrics.text).toContain('無敵の笑顔で荒らすメディア');
            expect(get).toHaveBeenCalledTimes(3);
        });

        it('should return empty lyrics when all candidates score below threshold', async () => {
            const get = jest.fn((url: string) => {
                if (url.startsWith('https://lrclib.net/api/get?')) {
                    return throwError({ status: 404 });
                }
                return of<LrcLibRecord[]>([
                    { id: 9, trackName: 'Completely Different Title', artistName: 'Unknown Band', plainLyrics: 'text' },
                ]);
            });
            const api = new LrcLibApi({ get } as unknown as HttpClient);

            const lyrics = await api.getLyricsAsync('Queen', 'Bohemian Rhapsody');

            expect(lyrics.sourceName).toEqual('');
            expect(lyrics.text).toEqual('');
            expect(lyrics.isSynced).toBe(false);
        });
    });
});
