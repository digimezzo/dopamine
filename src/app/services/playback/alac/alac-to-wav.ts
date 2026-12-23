import log from 'electron-log';
import { AlacDecoder, AlacFrame } from './alac-decoder';
import { Mp4AlacTrack } from './mp4-alac-reader';

export const WAV_HEADER_SIZE = 44;
const FRAMES_PER_SLICE = 64;

export enum WavFormat {
    Pcm = 1,
    Float = 3,
    ALaw = 6,
    MuLaw = 7,
}

// ALAC stores 5.1 as C L R Ls Rs LFE, WAV expects L R C LFE Ls Rs.
const CHANNEL_ORDER: { [channels: number]: number[] | undefined } = { 1: [0], 2: [0, 1], 6: [1, 2, 0, 5, 3, 4] };

export async function alacToWavAsync(track: Mp4AlacTrack): Promise<Uint8Array> {
    const decoder = new AlacDecoder(track.cookie);
    const { bitDepth, numChannels, sampleRate, frameLength } = decoder.config;
    const order = CHANNEL_ORDER[numChannels];

    if (!order || ![16, 20, 24, 32].includes(bitDepth)) {
        throw new Error(`Unsupported ALAC format: ${numChannels} channels, ${bitDepth} bits`);
    }

    const bytesPerSample = Math.ceil(bitDepth / 8);
    // 20 bit samples are stored in the upper bits of 24
    const padding = bytesPerSample * 8 - bitDepth;
    const blockAlign = numChannels * bytesPerSample;
    const wav = new Uint8Array(WAV_HEADER_SIZE + track.frames.length * frameLength * blockAlign);
    // Electron only runs on little-endian processors, so 16 bit samples can be written directly
    const words = new Int16Array(wav.buffer, WAV_HEADER_SIZE, bytesPerSample === 2 ? (wav.length - WAV_HEADER_SIZE) / 2 : 0);
    let offset = WAV_HEADER_SIZE;

    let damagedFrames = 0;

    for (let index = 0; index < track.frames.length; index++) {
        let frame: AlacFrame;

        try {
            frame = decoder.decodeFrame(track.frames[index]);
        } catch (e: unknown) {
            damagedFrames++;

            if (damagedFrames === track.frames.length) {
                throw e;
            }

            // The WAV data is still zero here, so a damaged frame plays as silence
            offset += frameLength * blockAlign;
            continue;
        }

        const { channels, numSamples } = frame;

        for (let c = 0; c < numChannels; c++) {
            const samples = channels[order[c]];

            if (bytesPerSample === 2) {
                let word = (offset - WAV_HEADER_SIZE) / 2 + c;

                for (let i = 0; i < numSamples; i++, word += numChannels) {
                    words[word] = samples[i];
                }
            } else {
                let byte = offset + c * bytesPerSample;

                for (let i = 0; i < numSamples; i++, byte += blockAlign) {
                    const value = samples[i] << padding;
                    wav[byte] = value;
                    wav[byte + 1] = value >> 8;
                    wav[byte + 2] = value >> 16;

                    if (bytesPerSample === 4) {
                        wav[byte + 3] = value >> 24;
                    }
                }
            }
        }

        offset += numSamples * blockAlign;

        if (index % FRAMES_PER_SLICE === FRAMES_PER_SLICE - 1) {
            await yieldToEventLoopAsync();
        }
    }

    writeWavHeader(wav, offset - WAV_HEADER_SIZE, numChannels, sampleRate, bytesPerSample);

    if (damagedFrames > 0) {
        log.warn(`[alacToWavAsync] ${damagedFrames} of ${track.frames.length} ALAC frames are damaged and play as silence.`);
    }

    return wav.subarray(0, offset);
}

// Keeps the UI responsive while decoding. Unlike timers, messages aren't throttled when the window is in the background.
export function yieldToEventLoopAsync(): Promise<void> {
    return new Promise((resolve) => {
        if (typeof MessageChannel === 'undefined') {
            setTimeout(resolve);
            return;
        }

        const channel = new MessageChannel();
        channel.port1.onmessage = () => {
            channel.port1.close();
            resolve();
        };
        channel.port2.postMessage(undefined);
    });
}

export function writeWavHeader(
    wav: Uint8Array,
    dataSize: number,
    channels: number,
    sampleRate: number,
    bytesPerSample: number,
    format: WavFormat = WavFormat.Pcm,
): void {
    const view = new DataView(wav.buffer);
    const writeText = (offset: number, text: string): void =>
        wav.set(
            [...text].map((c) => c.charCodeAt(0)),
            offset,
        );

    writeText(0, 'RIFF');
    view.setUint32(4, 36 + dataSize, true);
    writeText(8, 'WAVEfmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, format, true);
    view.setUint16(22, channels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * channels * bytesPerSample, true);
    view.setUint16(32, channels * bytesPerSample, true);
    view.setUint16(34, bytesPerSample * 8, true);
    writeText(36, 'data');
    view.setUint32(40, dataSize, true);
}
