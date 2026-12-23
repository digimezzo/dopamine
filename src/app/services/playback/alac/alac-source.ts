import { alacToWavAsync } from './alac-to-wav';
import { readMp4AlacTrack } from './mp4-alac-reader';

// Current, preloaded and previous track
const MAX_CACHED_SOURCES = 3;

// Chromium can't play ALAC, so ALAC files are decoded to an in-memory WAV file.
export class AlacSource {
    private static sources: Map<string, Promise<string>> = new Map();

    public static canContainAlac(url: string): boolean {
        return url.toLowerCase().endsWith('.m4a');
    }

    // Returns a playable URL. This is the given URL if the file is not ALAC or cannot be decoded.
    public static resolveAsync(url: string): Promise<string> {
        const source: Promise<string> = this.sources.get(url) ?? this.createAsync(url);

        // Re-insert to keep the most recently used entry last
        this.sources.delete(url);
        this.sources.set(url, source);

        for (const [oldUrl, oldSource] of this.sources) {
            if (this.sources.size <= MAX_CACHED_SOURCES) {
                break;
            }

            this.sources.delete(oldUrl);
            void oldSource.then((playableUrl) => {
                if (playableUrl !== oldUrl) {
                    URL.revokeObjectURL(playableUrl);
                }
            });
        }

        return source;
    }

    private static async createAsync(url: string): Promise<string> {
        try {
            const response = await fetch(url);
            const track = readMp4AlacTrack(new Uint8Array(await response.arrayBuffer()));

            if (!track) {
                return url;
            }

            const wav = await alacToWavAsync(track);

            return URL.createObjectURL(new Blob([wav as BlobPart], { type: 'audio/wav' }));
        } catch (e: unknown) {
            // The player will fail on the original file and report the error.
            console.error(`Could not decode ALAC file '${url}'`, e);
            this.sources.delete(url);

            return url;
        }
    }
}
