import { aiffToWavPartsAsync } from './aiff-caf-to-wav';

// 80 bit floats
const RATE_44100 = '400eac44000000000000';
const RATE_96000 = '400fbb80000000000000';

function chunk(type: string, body: Buffer): Buffer {
    const header = Buffer.alloc(8);
    header.write(type, 0, 'latin1');
    header.writeUInt32BE(body.length, 4);

    return Buffer.concat([header, body, Buffer.alloc(body.length % 2)]);
}

function common(channels: number, bits: number, compressionType: string = '', rate: string = RATE_44100): Buffer {
    const body = Buffer.alloc(8);
    body.writeUInt16BE(channels, 0);
    body.writeUInt16BE(bits, 6);

    return chunk('COMM', Buffer.concat([body, Buffer.from(rate, 'hex'), Buffer.from(compressionType, 'latin1')]));
}

function soundData(audio: number[] | Buffer, offset: number = 0): Buffer {
    const header = Buffer.alloc(8 + offset, 0xee);
    header.writeUInt32BE(offset, 0);

    return chunk('SSND', Buffer.concat([header, Buffer.from(audio as Buffer)]));
}

function aiff(...chunks: Buffer[]): Uint8Array {
    return new Uint8Array(chunk('FORM', Buffer.concat([Buffer.from('AIFF'), ...chunks])));
}

function aifc(...chunks: Buffer[]): Uint8Array {
    return new Uint8Array(chunk('FORM', Buffer.concat([Buffer.from('AIFC'), ...chunks])));
}

const toWavAsync = async (file: Uint8Array): Promise<Buffer> => Buffer.concat(await aiffToWavPartsAsync(file));
const audioOf = (wav: Buffer): number[] => [...wav.subarray(44)];

describe('aiffToWavPartsAsync', () => {
    it.each([
        { name: '8 bit', bits: 8, input: [0, 127, 128, 255], output: [128, 255, 0, 127], outputBits: 8 },
        { name: '12 bit', bits: 12, input: [1, 0x20, 3, 0x40], output: [0x20, 1, 0x40, 3], outputBits: 16 },
        { name: '16 bit', bits: 16, input: [1, 2, 3, 4], output: [2, 1, 4, 3], outputBits: 16 },
        { name: '24 bit', bits: 24, input: [1, 2, 3, 4, 5, 6], output: [3, 2, 1, 6, 5, 4], outputBits: 24 },
        { name: '32 bit', bits: 32, input: [1, 2, 3, 4], output: [4, 3, 2, 1], outputBits: 32 },
    ])('should convert $name AIFF', async ({ bits, input, output, outputBits }) => {
        const wav = await toWavAsync(aiff(common(1, bits), soundData(input)));

        expect(audioOf(wav)).toEqual(output);
        expect([wav.readUInt16LE(20), wav.readUInt16LE(22), wav.readUInt32LE(24), wav.readUInt16LE(34)]).toEqual([1, 1, 44100, outputBits]);
    });

    it.each([
        { type: 'NONE', bits: 16, input: [1, 2, 3, 4], output: [2, 1, 4, 3], format: 1 },
        { type: 'twos', bits: 16, input: [1, 2, 3, 4], output: [2, 1, 4, 3], format: 1 },
        { type: 'sowt', bits: 16, input: [1, 2, 3, 4], output: [1, 2, 3, 4], format: 1 },
        // 0.5 as a 32 bit float
        { type: 'fl32', bits: 32, input: [0x3f, 0, 0, 0], output: [0, 0, 0, 0x3f], format: 3 },
        // 0.5 as a 64 bit float
        { type: 'FL64', bits: 64, input: [0x3f, 0xe0, 0, 0, 0, 0, 0, 0], output: [0, 0, 0, 0x3f], format: 3 },
        { type: 'alaw', bits: 16, input: [1, 2, 3], output: [1, 2, 3], format: 6 },
        { type: 'ULAW', bits: 8, input: [1, 2, 3], output: [1, 2, 3], format: 7 },
    ])('should convert $type AIFF-C', async ({ type, bits, input, output, format }) => {
        const wav = await toWavAsync(aifc(common(1, bits, type), soundData(input)));

        expect(audioOf(wav)).toEqual(output);
        expect(wav.readUInt16LE(20)).toEqual(format);
    });

    it('should convert IMA4 AIFF-C', async () => {
        const wav = await toWavAsync(aifc(common(2, 16, 'ima4'), soundData(Buffer.alloc(68, 0x11))));

        // 64 frames of 2 channels and 16 bits
        expect(audioOf(wav).length).toEqual(256);
    });

    it('should read chunks in any order, with an odd size, and with an offset before the audio', async () => {
        const file = aiff(chunk('NAME', Buffer.from('abc')), soundData([1, 2, 3, 4], 6), common(2, 16, '', RATE_96000));

        const wav = await toWavAsync(file);

        expect(audioOf(wav)).toEqual([2, 1, 4, 3]);
        expect([wav.readUInt16LE(22), wav.readUInt32LE(24)]).toEqual([2, 96000]);
    });

    it('should play the available audio of a truncated file', async () => {
        const file = aiff(common(1, 16), soundData([1, 2, 3, 4, 5, 6]));

        expect(audioOf(await toWavAsync(file.slice(0, -1)))).toEqual([2, 1, 4, 3]);
    });

    it.each([
        { name: 'data which is not AIFF', error: 'Not an AIFF file', file: new Uint8Array(100) },
        { name: 'an empty file', error: 'Not an AIFF file', file: new Uint8Array(0) },
        { name: 'a file without audio data', error: 'Incomplete', file: aiff(common(1, 16)) },
        { name: 'a file without a description', error: 'Incomplete', file: aiff(soundData([1, 2])) },
        { name: 'a file without audio', error: 'no audio', file: aiff(common(1, 16), soundData([])) },
        { name: 'a file without channels', error: 'no channels', file: aiff(common(0, 16), soundData([1, 2])) },
        { name: 'an unsupported format', error: "format: 'mac3'", file: aifc(common(1, 8, 'MAC3'), soundData([1, 2])) },
    ])('should reject $name', async ({ file, error }) => {
        await expect(toWavAsync(file)).rejects.toThrow(error);
    });
});
