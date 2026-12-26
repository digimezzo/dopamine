import { createHash } from 'crypto';
import { cafFixtures } from './caf-fixtures';
import { cafToWavPartsAsync } from './aiff-caf-to-wav';

const FLOAT = 1;
const LITTLE_ENDIAN = 2;

function chunk(type: string, body: Buffer, size: number = body.length): Buffer {
    const header = Buffer.alloc(12);
    header.write(type, 0, 'latin1');
    header.writeBigInt64BE(BigInt(size), 4);

    return Buffer.concat([header, body]);
}

function description(formatId: string, flags: number, bytesPerPacket: number, channels: number, bits: number): Buffer {
    const body = Buffer.alloc(32);
    body.writeDoubleBE(48000, 0);
    body.write(formatId, 8, 'latin1');
    [flags, bytesPerPacket, 1, channels, bits].forEach((value, i) => body.writeUInt32BE(value, 12 + i * 4));

    return chunk('desc', body);
}

function packetTable(packets: number, validFrames: number, primingFrames: number, sizes: number[] = []): Buffer {
    const body = Buffer.alloc(24);
    body.writeBigInt64BE(BigInt(packets), 0);
    body.writeBigInt64BE(BigInt(validFrames), 8);
    body.writeInt32BE(primingFrames, 16);

    return chunk('pakt', Buffer.concat([body, Buffer.from(sizes)]));
}

function data(audio: number[] | Buffer, size?: number): Buffer {
    return chunk('data', Buffer.concat([Buffer.alloc(4), Buffer.from(audio as Buffer)]), size);
}

const cafToWavAsync = async (file: Uint8Array): Promise<Uint8Array> => new Uint8Array(Buffer.concat(await cafToWavPartsAsync(file)));
const caf = (...chunks: Buffer[]): Uint8Array => new Uint8Array(Buffer.concat([Buffer.from('caff\0\x01\0\0', 'latin1'), ...chunks]));
// 4096 frames per packet, 16 bits, 2 channels, 48000 Hz
const alacConfig = Buffer.from('000010000010280a0e0200ff00000000000000000000bb80', 'hex');
const audioOf = (wav: Uint8Array): Buffer => Buffer.from(wav.subarray(44));

describe('cafToWavPartsAsync', () => {
    it.each(cafFixtures)('should decode $name like ffmpeg', async ({ file, sha256 }) => {
        const wav = await cafToWavAsync(new Uint8Array(Buffer.from(file, 'base64')));

        expect(createHash('sha256').update(wav.subarray(44)).digest('hex')).toEqual(sha256);
    });

    it.each([
        { name: '16 bit big-endian', flags: 0, bits: 16, input: [1, 2, 3, 4], output: [2, 1, 4, 3] },
        { name: '16 bit little-endian', flags: LITTLE_ENDIAN, bits: 16, input: [1, 2, 3, 4], output: [1, 2, 3, 4] },
        { name: '24 bit big-endian', flags: 0, bits: 24, input: [1, 2, 3, 4, 5, 6], output: [3, 2, 1, 6, 5, 4] },
        { name: '32 bit big-endian float', flags: FLOAT, bits: 32, input: [1, 2, 3, 4], output: [4, 3, 2, 1] },
        { name: '8 bit signed', flags: 0, bits: 8, input: [0, 127, 128, 255], output: [128, 255, 0, 127] },
    ])('should convert $name PCM', async ({ flags, bits, input, output }) => {
        const wav = await cafToWavAsync(caf(description('lpcm', flags, bits / 8, 1, bits), data(input)));

        expect([...audioOf(wav)]).toEqual(output);
        expect(Buffer.from(wav).readUInt16LE(20)).toEqual((flags & FLOAT) !== 0 ? 3 : 1);
        expect(Buffer.from(wav).readUInt32LE(24)).toEqual(48000);
        expect(Buffer.from(wav).readUInt16LE(34)).toEqual(bits);
    });

    it.each([
        { name: 'big-endian', flags: FLOAT },
        { name: 'little-endian', flags: FLOAT | LITTLE_ENDIAN },
    ])('should convert 64 bit $name float PCM to 32 bit', async ({ flags }) => {
        const samples = Buffer.alloc(16);
        [0.5, -0.25].forEach((value, i) =>
            (flags & LITTLE_ENDIAN) !== 0 ? samples.writeDoubleLE(value, i * 8) : samples.writeDoubleBE(value, i * 8),
        );

        const wav = await cafToWavAsync(caf(description('lpcm', flags, 16, 2, 64), data(samples)));

        const audio = audioOf(wav);
        expect([audio.length, audio.readFloatLE(0), audio.readFloatLE(4)]).toEqual([8, 0.5, -0.25]);
    });

    it('should convert PCM which is larger than one slice', async () => {
        const input = Buffer.alloc((2 ** 20 + 1) * 3, Buffer.from([1, 2, 3]));

        const wav = await cafToWavAsync(caf(description('lpcm', 0, 3, 1, 24), data(input)));

        expect(audioOf(wav).equals(Buffer.alloc(input.length, Buffer.from([3, 2, 1])))).toBe(true);
    });

    it.each([
        { formatId: 'alaw', format: 6 },
        { formatId: 'ulaw', format: 7 },
    ])('should pass through $formatId', async ({ formatId, format }) => {
        const wav = await cafToWavAsync(caf(description(formatId, 0, 1, 1, 8), data([1, 2, 3])));

        expect([...audioOf(wav)]).toEqual([1, 2, 3]);
        expect(Buffer.from(wav).readUInt16LE(20)).toEqual(format);
    });

    it('should read audio data which runs to the end of the file', async () => {
        const wav = await cafToWavAsync(caf(description('lpcm', LITTLE_ENDIAN, 2, 1, 16), data([1, 2, 3, 4], -1)));

        expect([...audioOf(wav)]).toEqual([1, 2, 3, 4]);
    });

    it('should drop an incomplete last frame', async () => {
        const wav = await cafToWavAsync(caf(description('lpcm', 0, 4, 2, 16), data([1, 2, 3, 4, 5, 6, 7])));

        expect([...audioOf(wav)]).toEqual([2, 1, 4, 3]);
    });

    it('should drop the priming and padding frames of IMA4', async () => {
        const audio = Buffer.alloc(68, 0x11);
        const complete = await cafToWavAsync(caf(description('ima4', 0, 34, 1, 0), data(audio)));

        const trimmed = await cafToWavAsync(caf(description('ima4', 0, 34, 1, 0), packetTable(2, 100, 10), data(audio)));

        expect(audioOf(complete).length).toEqual(256);
        expect(audioOf(trimmed)).toEqual(audioOf(complete).subarray(20, 220));
    });

    it('should read an ALAC configuration without atoms around it', async () => {
        const { file, sha256 } = cafFixtures[1];
        const wrapped = Buffer.from(file, 'base64');
        const start = wrapped.indexOf('kuki');
        const end = start + 12 + Number(wrapped.readBigInt64BE(start + 4));
        const config = wrapped.subarray(start + 12 + 24, start + 12 + 48);

        const wav = await cafToWavAsync(
            new Uint8Array(Buffer.concat([wrapped.subarray(0, start), chunk('kuki', config), wrapped.subarray(end)])),
        );

        expect(createHash('sha256').update(audioOf(wav)).digest('hex')).toEqual(sha256);
    });

    it('should decode AAC with Chromium and drop the priming and padding frames', async () => {
        const decodeAudioData = jest.fn().mockResolvedValue({
            length: 5,
            numberOfChannels: 2,
            getChannelData: (channel: number) => new Float32Array(channel === 0 ? [0, 0.5, 1, -1, 0] : [0, -0.5, 0.25, 0, 0]),
        });
        const context = jest.fn(() => ({ decodeAudioData }));
        Object.assign(globalThis, { OfflineAudioContext: context });

        const wav = await cafToWavAsync(caf(description('aac ', 2, 0, 2, 0), packetTable(2, 3, 1, [2, 1]), data([1, 2, 3])));

        expect(context).toHaveBeenCalledWith(1, 1, 48000);
        // prettier-ignore
        expect([...new Uint8Array(decodeAudioData.mock.calls[0][0])]).toEqual([
            0xff, 0xf1, 0x4c, 0x80, 0x01, 0x3f, 0xfc, 1, 2,
            0xff, 0xf1, 0x4c, 0x80, 0x01, 0x1f, 0xfc, 3,
        ]);
        expect([...new Int16Array(new Uint8Array(audioOf(wav)).buffer)]).toEqual([16384, -16384, 32767, 8192, -32768, 0]);
    });

    it.each([
        { name: 'data which is not CAF', error: 'Not a CAF file', file: new Uint8Array(100) },
        { name: 'an empty file', error: 'Not a CAF file', file: new Uint8Array(0) },
        { name: 'a file without an audio data chunk', error: 'Incomplete', file: caf(description('lpcm', 0, 2, 1, 16)) },
        { name: 'a file without audio', error: 'no audio', file: caf(description('lpcm', 0, 2, 1, 16), data([])) },
        {
            name: 'ALAC without a packet table',
            error: 'no audio',
            file: caf(description('alac', 0, 0, 2, 0), chunk('kuki', alacConfig), data([1, 2])),
        },
        { name: 'an unsupported format', error: "format: 'opus'", file: caf(description('opus', 0, 0, 2, 0), data([1, 2])) },
        { name: 'an unsupported sample size', error: 'PCM format', file: caf(description('lpcm', 0, 4, 1, 24), data([1, 2, 3, 4])) },
        { name: 'a file without channels', error: 'no channels', file: caf(description('ima4', 0, 34, 0, 0), data([1, 2])) },
        {
            name: 'ALAC without configuration',
            error: 'no ALAC configuration',
            file: caf(description('alac', 0, 0, 2, 0), packetTable(1, 1, 0, [2]), data([1, 2])),
        },
        {
            name: 'a truncated ALAC packet',
            error: 'Truncated',
            file: caf(description('alac', 0, 0, 2, 0), chunk('kuki', Buffer.alloc(24)), packetTable(1, 1, 0, [0x81, 0x00]), data([1, 2])),
        },
    ])('should reject $name', async ({ file, error }) => {
        await expect(cafToWavAsync(file)).rejects.toThrow(error);
    });
});
