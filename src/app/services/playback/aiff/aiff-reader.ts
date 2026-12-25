import { CafFile } from '../caf/caf-reader';

const COMMON_CHUNK_SIZE = 18;
const SOUND_DATA_HEADER_SIZE = 8;

// Reads an AIFF or AIFF-C file. These contain the same kinds of audio as CAF files, so the result can be converted like a CAF file.
// See https://www.mmsp.ece.mcgill.ca/Documents/AudioFormats/AIFF/AIFF.html
export function readAiff(data: Uint8Array): CafFile {
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const text = (offset: number): string => String.fromCharCode(...data.subarray(offset, offset + 4));
    const chunks: Map<string, Uint8Array> = new Map();
    let offset = 12;

    if (data.length < offset || text(0) !== 'FORM' || !['AIFF', 'AIFC'].includes(text(8))) {
        throw new Error('Not an AIFF file');
    }

    while (offset + 8 <= data.length) {
        const start = offset + 8;
        const size = view.getUint32(offset + 4);
        chunks.set(text(offset), data.subarray(start, start + size));
        // Chunks are padded to an even size
        offset = start + size + (size % 2);
    }

    const common = chunks.get('COMM');
    const soundData = chunks.get('SSND');

    if (!common || common.length < COMMON_CHUNK_SIZE || !soundData || soundData.length < SOUND_DATA_HEADER_SIZE) {
        throw new Error('Incomplete AIFF file');
    }

    const fields = new DataView(common.buffer, common.byteOffset, common.byteLength);
    // Only AIFF-C files have a compression type. Some programs write it in capitals.
    const compressionType = String.fromCharCode(...common.subarray(18, 22)).toLowerCase() || 'none';
    const isFloat = ['fl32', 'fl64'].includes(compressionType);
    // Samples are stored in the upper bits of whole bytes
    const bitsPerChannel = isFloat ? Number(compressionType.slice(2)) : Math.ceil(fields.getUint16(6) / 8) * 8;
    const channels = fields.getUint16(0);

    return {
        formatId: isFloat || ['none', 'twos', 'sowt'].includes(compressionType) ? 'lpcm' : compressionType,
        sampleRate: readSampleRate(fields),
        channels,
        bitsPerChannel,
        isFloat,
        isLittleEndian: compressionType === 'sowt',
        bytesPerPacket: (bitsPerChannel / 8) * channels,
        packetSizes: [],
        primingFrames: 0,
        audio: soundData.subarray(SOUND_DATA_HEADER_SIZE + new DataView(soundData.buffer, soundData.byteOffset).getUint32(0)),
    };
}

// The sample rate is an 80 bit float: 16 bits for the sign and exponent, and a 64 bit mantissa of which the upper 32 bits are enough
function readSampleRate(fields: DataView): number {
    return fields.getUint32(10) * 2 ** (fields.getUint16(8) - 16383 - 31);
}
