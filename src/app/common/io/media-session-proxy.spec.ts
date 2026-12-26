import * as fs from 'fs-extra';
import * as os from 'os';
import * as path from 'path';
import { Constants } from '../application/constants';
import { MediaSessionProxy } from './media-session-proxy';

describe('MediaSessionProxy', () => {
    const originalBlob: typeof Blob = globalThis.Blob;
    let mediaSession: { metadata: MediaMetadataInit | null };
    let blobs: Map<string, string>;
    let proxy: MediaSessionProxy;

    beforeEach(() => {
        mediaSession = { metadata: null };
        blobs = new Map();
        document.documentElement.style.setProperty('--theme-primary-color', '#111111');
        document.documentElement.style.setProperty('--theme-secondary-color', '#222222');
        document.documentElement.style.setProperty('--theme-album-cover-background', '#333333');
        Object.defineProperty(window.navigator, 'mediaSession', { value: mediaSession, configurable: true });
        (globalThis as any).MediaMetadata = class {
            public constructor(init: MediaMetadataInit) {
                Object.assign(this, init);
            }
        };
        (globalThis as any).Blob = class {
            public constructor(public parts: string[]) {}
        };
        let count: number = 0;
        URL.createObjectURL = (blob: any) => {
            const url: string = `blob:${++count}`;
            blobs.set(url, blob.parts.join(''));

            return url;
        };
        URL.revokeObjectURL = (url: string) => void blobs.delete(url);

        proxy = new MediaSessionProxy();
    });

    afterEach(() => {
        document.documentElement.removeAttribute('style');
        globalThis.Blob = originalBlob;
        delete (window.navigator as any).mediaSession;
        delete (globalThis as any).MediaMetadata;
        delete (URL as any).createObjectURL;
        delete (URL as any).revokeObjectURL;
    });

    function getArtwork(): string {
        return blobs.get(mediaSession.metadata!.artwork![0].src)!;
    }

    function expectLogo(): void {
        expect(getArtwork()).toContain('width="512" height="512"');
        expect(getArtwork()).toContain('stop-color="#111111"');
        expect(getArtwork()).toContain('stop-color="#222222"');
        expect(getArtwork()).toContain('fill="#333333"');
    }

    describe('setMetadata', () => {
        it('should set the texts and enlarge a small cover', () => {
            proxy.setMetadata('title1', 'artist1', 'album1', 'data:image/jpg;base64,AAAA');

            expect(mediaSession.metadata).toMatchObject({ title: 'title1', artist: 'artist1', album: 'album1' });
            expect(getArtwork()).toContain('<image width="512" height="512" href="data:image/jpeg;base64,AAAA"/>');
        });

        it('should not change a cover which is large enough', () => {
            const cover: Buffer = Buffer.alloc(10_001, 'a');

            proxy.setMetadata('title1', 'artist1', 'album1', 'data:image/jpg;base64,' + cover.toString('base64'));

            expect(getArtwork()).toBe(cover.toString());
        });

        it('should set a cover from a file', () => {
            const directory: string = fs.mkdtempSync(path.join(os.tmpdir(), 'media-session-proxy-'));

            try {
                const file: string = path.join(directory, 'cover 100%.jpg');
                fs.writeFileSync(file, Buffer.from([0, 0, 0]));

                proxy.setMetadata('title1', 'artist1', 'album1', 'file:///' + file);

                expect(getArtwork()).toContain('href="data:image/jpeg;base64,AAAA"');
            } finally {
                fs.removeSync(directory);
            }
        });

        it('should set the logo in the theme colors if there is no cover', () => {
            proxy.setMetadata('title1', 'artist1', 'album1', Constants.emptyImage);

            expectLogo();
        });

        it('should release the previous cover', () => {
            proxy.setMetadata('title1', 'artist1', 'album1', 'data:image/jpg;base64,AAAA');
            proxy.setMetadata('title2', 'artist2', 'album2', 'data:image/jpg;base64,BBBB');

            expect(blobs.size).toBe(1);
            expect(getArtwork()).toContain('BBBB');
        });
    });

    describe('clearMetadata', () => {
        it('should clear the texts and replace the cover by the logo', () => {
            proxy.setMetadata('title1', 'artist1', 'album1', 'data:image/jpg;base64,AAAA');

            proxy.clearMetadata();

            expect(mediaSession.metadata).toMatchObject({ title: '', artist: '', album: '' });
            expectLogo();
        });
    });
});
