import { AlacDecoder } from './alac-decoder';
import { Mp4AlacTrack } from './mp4-alac-reader';

const HEADER_SIZE = 44;
const FRAMES_PER_SLICE = 64;

// ALAC stores 5.1 as C L R Ls Rs LFE, WAV expects L R C LFE Ls Rs.
const CHANNEL_ORDER: { [channels: number]: number[] | undefined } = { 1: [0], 2: [0, 1], 6: [1, 2, 0, 5, 3, 4] };

export async function alacToWavAsync(track: Mp4AlacTrack): Promise<Uint8Array> {
    const decoder = new AlacDecoder(track.cookie);
    const { bitDepth, numChannels, sampleRate, frameLength } = decoder.config;
    const order = CHANNEL_ORDER[numChannels];

    if (!order || ![16, 20, 24].includes(bitDepth)) {
        throw new Error(`Unsupported ALAC format: ${numChannels} channels, ${bitDepth} bits`);
    }

    const bytesPerSample = bitDepth === 16 ? 2 : 3;
    // 20 bit samples are stored in the upper bits of 24
    const padding = bytesPerSample * 8 - bitDepth;
    const blockAlign = numChannels * bytesPerSample;
    const wav = new Uint8Array(HEADER_SIZE + track.frames.length * frameLength * blockAlign);
    // Electron only runs on little-endian processors, so 16 bit samples can be written directly
    const words = new Int16Array(wav.buffer, HEADER_SIZE, bytesPerSample === 2 ? (wav.length - HEADER_SIZE) / 2 : 0);
    let offset = HEADER_SIZE;

    for (let index = 0; index < track.frames.length; index++) {
        const { channels, numSamples } = decoder.decodeFrame(track.frames[index]);

        for (let c = 0; c < numChannels; c++) {
            const samples = channels[order[c]];

            if (bytesPerSample === 2) {
                let word = (offset - HEADER_SIZE) / 2 + c;

                for (let i = 0; i < numSamples; i++, word += numChannels) {
                    words[word] = samples[i];
                }
            } else {
                let byte = offset + c * 3;

                for (let i = 0; i < numSamples; i++, byte += blockAlign) {
                    const value = samples[i] << padding;
                    wav[byte] = value;
                    wav[byte + 1] = value >> 8;
                    wav[byte + 2] = value >> 16;
                }
            }
        }

        offset += numSamples * blockAlign;

        if (index % FRAMES_PER_SLICE === FRAMES_PER_SLICE - 1) {
            await yieldToEventLoopAsync();
        }
    }

    writeHeader(wav, offset - HEADER_SIZE, numChannels, sampleRate, bytesPerSample);

    return wav.subarray(0, offset);
}

// Keeps the UI responsive while decoding. Unlike timers, messages aren't throttled when the window is in the background.
function yieldToEventLoopAsync(): Promise<void> {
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

function writeHeader(wav: Uint8Array, dataSize: number, channels: number, sampleRate: number, bytesPerSample: number): void {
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
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, channels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * channels * bytesPerSample, true);
    view.setUint16(32, channels * bytesPerSample, true);
    view.setUint16(34, bytesPerSample * 8, true);
    writeText(36, 'data');
    view.setUint32(40, dataSize, true);
}
