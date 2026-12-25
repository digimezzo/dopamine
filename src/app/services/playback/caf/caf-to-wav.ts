import { alacToWavAsync, WAV_HEADER_SIZE, WavFormat, writeWavHeader, yieldToEventLoopAsync } from '../alac/alac-to-wav';
import { readAiff } from '../aiff/aiff-reader';
import { decodeAacAsync } from './aac-decoder';
import { CafFile, readCaf } from './caf-reader';
import { IMA4_BLOCK_SIZE, IMA4_FRAMES_PER_PACKET, Ima4Decoder } from './ima4-decoder';

const PCM_SAMPLES_PER_SLICE = 2 ** 20;
const IMA4_PACKETS_PER_SLICE = 4096;
const ALAC_CONFIG_SIZE = 24;

// Returns the consecutive parts of a WAV file, so that large files don't need to be copied. This can change the given data.
export async function cafToWavPartsAsync(data: Uint8Array): Promise<Uint8Array[]> {
    return toWavPartsAsync(readCaf(data));
}

export async function aiffToWavPartsAsync(data: Uint8Array): Promise<Uint8Array[]> {
    return toWavPartsAsync(readAiff(data));
}

async function toWavPartsAsync(caf: CafFile): Promise<Uint8Array[]> {
    if (caf.channels === 0) {
        throw new Error('The file has no channels');
    }

    const wavParts = await convertAsync(caf);

    if (wavParts.reduce((size, part) => size + part.length, 0) <= WAV_HEADER_SIZE) {
        throw new Error('The file has no audio');
    }

    return wavParts;
}

async function convertAsync(caf: CafFile): Promise<Uint8Array[]> {
    switch (caf.formatId) {
        case 'lpcm':
            return pcmToWavPartsAsync(caf);
        case 'alac':
            return [await alacToWavAsync({ cookie: getAlacConfig(caf), frames: getPackets(caf) })];
        case 'aac ':
            return samplesToWavParts(caf, await decodeAacAsync(getPackets(caf), caf.sampleRate, caf.channels));
        case 'ima4':
            return ima4ToWavPartsAsync(caf);
        case 'alaw':
            return createWavParts(caf, caf.audio, 1, WavFormat.ALaw);
        case 'ulaw':
            return createWavParts(caf, caf.audio, 1, WavFormat.MuLaw);
        default:
            throw new Error(`Unsupported audio format: '${caf.formatId}'`);
    }
}

function createWavParts(caf: CafFile, audio: Uint8Array, bytesPerSample: number, format: WavFormat): Uint8Array[] {
    const size = audio.length - (audio.length % (caf.channels * bytesPerSample));
    const header = new Uint8Array(WAV_HEADER_SIZE);
    writeWavHeader(header, size, caf.channels, caf.sampleRate, bytesPerSample, format);

    return [header, audio.subarray(0, size)];
}

async function pcmToWavPartsAsync(caf: CafFile): Promise<Uint8Array[]> {
    const { audio, isFloat, isLittleEndian } = caf;
    const bytes = caf.bitsPerChannel / 8;

    if (!(isFloat ? [4, 8] : [1, 2, 3, 4]).includes(bytes) || caf.bytesPerPacket !== bytes * caf.channels) {
        throw new Error(`Unsupported PCM format: ${caf.bitsPerChannel} bits, ${caf.bytesPerPacket} bytes per packet`);
    }

    // Chromium can't play 64 bit WAV files
    const outputBytes = Math.min(bytes, 4);
    const sampleCount = Math.floor(audio.length / bytes);

    if (!isLittleEndian || bytes === 1 || bytes === 8) {
        for (let start = 0; start < sampleCount; start += PCM_SAMPLES_PER_SLICE) {
            convertPcmSamples(audio, bytes, isLittleEndian, start, Math.min(start + PCM_SAMPLES_PER_SLICE, sampleCount));
            await yieldToEventLoopAsync();
        }
    }

    return createWavParts(caf, audio.subarray(0, sampleCount * outputBytes), outputBytes, isFloat ? WavFormat.Float : WavFormat.Pcm);
}

// Converts in place, because these files can be large
function convertPcmSamples(audio: Uint8Array, bytes: number, isLittleEndian: boolean, start: number, end: number): void {
    const samples = Buffer.from(audio.buffer, audio.byteOffset + start * bytes, (end - start) * bytes);

    if (bytes === 1) {
        // 8 bit samples are signed in CAF and AIFF, but unsigned in WAV
        for (let i = 0; i < samples.length; i++) {
            samples[i] ^= 0x80;
        }
    } else if (bytes === 2) {
        samples.swap16();
    } else if (bytes === 3) {
        for (let i = 0; i < samples.length; i += 3) {
            const byte = samples[i];
            samples[i] = samples[i + 2];
            samples[i + 2] = byte;
        }
    } else if (bytes === 4) {
        samples.swap32();
    } else {
        const view = new DataView(audio.buffer, audio.byteOffset, audio.byteLength);

        for (let i = start; i < end; i++) {
            view.setFloat32(i * 4, view.getFloat64(i * 8, isLittleEndian), true);
        }
    }
}

async function ima4ToWavPartsAsync(caf: CafFile): Promise<Uint8Array[]> {
    const { channels, audio } = caf;
    const packetSize = channels * IMA4_BLOCK_SIZE;
    const packetCount = Math.floor(audio.length / packetSize);
    const samplesPerPacket = channels * IMA4_FRAMES_PER_PACKET;
    const samples = new Int16Array(packetCount * samplesPerPacket);
    const decoder = new Ima4Decoder(channels);

    for (let i = 0; i < packetCount; i++) {
        decoder.decodePacket(
            audio.subarray(i * packetSize, (i + 1) * packetSize),
            samples.subarray(i * samplesPerPacket, (i + 1) * samplesPerPacket),
        );

        if (i % IMA4_PACKETS_PER_SLICE === IMA4_PACKETS_PER_SLICE - 1) {
            await yieldToEventLoopAsync();
        }
    }

    return samplesToWavParts(caf, samples);
}

function samplesToWavParts(caf: CafFile, samples: Int16Array): Uint8Array[] {
    // Encoders add frames at the start, and at the end to fill the last packet
    const start = caf.primingFrames * caf.channels;
    const end = caf.validFrames === undefined ? samples.length : start + caf.validFrames * caf.channels;
    const valid = samples.subarray(start, end);

    // Electron only runs on little-endian processors, so the samples can be copied as they are
    return createWavParts(caf, new Uint8Array(valid.buffer, valid.byteOffset, valid.byteLength), 2, WavFormat.Pcm);
}

function getAlacConfig(caf: CafFile): Uint8Array {
    let cookie = caf.cookie ?? new Uint8Array(0);

    // Older files wrap the configuration in a 'frma' and an 'alac' atom of 12 bytes each
    for (const type of ['frma', 'alac']) {
        if (String.fromCharCode(...cookie.subarray(4, 8)) === type) {
            cookie = cookie.subarray(12);
        }
    }

    if (cookie.length < ALAC_CONFIG_SIZE) {
        throw new Error('CAF file has no ALAC configuration');
    }

    return cookie.slice(0, ALAC_CONFIG_SIZE);
}

function getPackets(caf: CafFile): Uint8Array[] {
    let offset = 0;

    return caf.packetSizes.map((size) => {
        const packet = caf.audio.subarray(offset, offset + size);
        offset += size;

        if (packet.length < size) {
            throw new Error('Truncated CAF file');
        }

        return packet;
    });
}
