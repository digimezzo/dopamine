import log from 'electron-log';
import { alacToWavAsync } from './alac/alac-to-wav';
import { readMp4AlacTrack } from './alac/mp4-alac-reader';
import { aiffToWavPartsAsync, cafToWavPartsAsync } from './aiff-caf/aiff-caf-to-wav';
import { readFlacWithoutInvalidPicturesAsync } from './flac/flac-pictures';
import { MidiSynthesisProgress } from './midi/midi-synthesis-progress';
import { midiToWavAsync } from './midi/midi-to-wav';
import { repairMp3 } from './mp3/mp3-repair';

// Current, preloaded and previous track
const MAX_CACHED_SOURCES = 3;

// Chromium can't play ALAC, or any CAF or AIFF file, so these are converted to an in-memory WAV file.
// MIDI files are synthesized to an in-memory WAV file.
// It also can't play FLAC files with an invalid picture, so these are played from memory without that picture.
// It stops in the middle of some damaged MP3 files, so these are played from memory without the damaged data.
export class DecodedAudioSource {
    private static sources: Map<string, Promise<string>> = new Map();

    public static mayNeedDecoding(url: string): boolean {
        return /\.(m4a|m4r)$/i.test(url) || this.isCaf(url) || this.isMidi(url) || this.isAiff(url) || this.isFlac(url) || this.isMp3(url);
    }

    // Returns a playable URL. This is the given URL if the file doesn't need decoding or cannot be decoded.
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

    private static isCaf(url: string): boolean {
        return url.toLowerCase().endsWith('.caf');
    }

    private static isAiff(url: string): boolean {
        return /\.(aif|aiff|aifc)$/i.test(url);
    }

    private static isFlac(url: string): boolean {
        return url.toLowerCase().endsWith('.flac');
    }

    private static isMidi(url: string): boolean {
        return /\.midi?$/i.test(url);
    }

    private static isMp3(url: string): boolean {
        return url.toLowerCase().endsWith('.mp3');
    }

    private static async createAsync(url: string): Promise<string> {
        try {
            if (this.isMidi(url)) {
                MidiSynthesisProgress.report(url, 0);
            }

            if (this.isFlac(url)) {
                // Reverses PathUtils.createPlayableAudioFilePath()
                const flac: Buffer | undefined = await readFlacWithoutInvalidPicturesAsync(decodeURIComponent(url.replace('file:///', '')));

                return flac == undefined ? url : URL.createObjectURL(new Blob([flac as BlobPart], { type: 'audio/flac' }));
            }

            const response = await fetch(url);
            const data = new Uint8Array(await response.arrayBuffer());

            if (this.isMp3(url)) {
                const mp3Parts: Uint8Array[] | undefined = repairMp3(data);

                return mp3Parts == undefined ? url : URL.createObjectURL(new Blob(mp3Parts as BlobPart[], { type: 'audio/mpeg' }));
            }

            let wavParts: Uint8Array[];

            if (this.isCaf(url)) {
                wavParts = await cafToWavPartsAsync(data);
            } else if (this.isMidi(url)) {
                wavParts = await midiToWavAsync(data, (percentage) => MidiSynthesisProgress.report(url, percentage));
            } else if (this.isAiff(url)) {
                wavParts = await aiffToWavPartsAsync(data);
            } else {
                const track = readMp4AlacTrack(data);

                if (!track) {
                    return url;
                }

                wavParts = [await alacToWavAsync(track)];
            }

            return URL.createObjectURL(new Blob(wavParts as BlobPart[], { type: 'audio/wav' }));
        } catch (e: unknown) {
            // The player will fail on the original file and report the error.
            log.error(`[DecodedAudioSource] [createAsync] Could not decode file '${url}'.`, e);
            this.sources.delete(url);

            return url;
        } finally {
            if (this.isMidi(url)) {
                MidiSynthesisProgress.finish(url);
            }
        }
    }
}
