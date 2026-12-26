import { yieldToEventLoopAsync } from '../alac/alac-to-wav';

const ADTS_HEADER_SIZE = 7;
const MAX_ADTS_FRAME_SIZE = 0x1fff;
const ADTS_SAMPLE_RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000];
const FRAMES_PER_SLICE = 2 ** 18;

// Decodes AAC-LC packets to interleaved 16 bit samples, using the decoder of Chromium.
export async function decodeAacAsync(packets: Uint8Array[], sampleRate: number, channels: number): Promise<Int16Array> {
    const context = new OfflineAudioContext(1, 1, sampleRate);
    const decoded = await context.decodeAudioData(createAdtsStream(packets, sampleRate, channels));
    const channelCount = decoded.numberOfChannels;
    const samples = new Int16Array(decoded.length * channelCount);

    for (let channel = 0; channel < channelCount; channel++) {
        const input = decoded.getChannelData(channel);

        for (let start = 0; start < input.length; start += FRAMES_PER_SLICE) {
            writeChannel(input.subarray(start, start + FRAMES_PER_SLICE), samples, start * channelCount + channel, channelCount);
            await yieldToEventLoopAsync();
        }
    }

    return samples;
}

function writeChannel(input: Float32Array, output: Int16Array, start: number, channelCount: number): void {
    for (let i = 0, index = start; i < input.length; i++, index += channelCount) {
        // Rounds like Math.round, which is much slower here
        const sample = Math.floor(input[i] * 32768 + 0.5);
        output[index] = sample < -32768 ? -32768 : sample > 32767 ? 32767 : sample;
    }
}

// Chromium can't open CAF files, but it can open an ADTS stream (.aac file), which is the same packets with a header before each.
function createAdtsStream(packets: Uint8Array[], sampleRate: number, channels: number): ArrayBuffer {
    const sampleRateIndex = ADTS_SAMPLE_RATES.indexOf(sampleRate);

    if (sampleRateIndex === -1 || channels > 6) {
        throw new Error(`Unsupported CAF AAC format: ${channels} channels, ${sampleRate} Hz`);
    }

    const stream = new Uint8Array(packets.reduce((size, packet) => size + ADTS_HEADER_SIZE + packet.length, 0));
    let offset = 0;

    for (const packet of packets) {
        const size = ADTS_HEADER_SIZE + packet.length;

        if (size > MAX_ADTS_FRAME_SIZE) {
            throw new Error('Invalid AAC packet in CAF file');
        }

        stream.set(
            [
                0xff,
                0xf1,
                // AAC-LC
                (1 << 6) | (sampleRateIndex << 2) | (channels >> 2),
                ((channels & 3) << 6) | (size >> 11),
                (size >> 3) & 0xff,
                ((size & 7) << 5) | 0x1f,
                0xfc,
            ],
            offset,
        );
        stream.set(packet, offset + ADTS_HEADER_SIZE);
        offset += size;
    }

    return stream.buffer;
}
