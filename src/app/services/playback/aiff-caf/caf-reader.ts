export interface CafFile {
    formatId: string;
    sampleRate: number;
    channels: number;
    bitsPerChannel: number;
    isFloat: boolean;
    isLittleEndian: boolean;
    bytesPerPacket: number;
    // Decoder configuration, only present for some formats
    cookie?: Uint8Array;
    // Only filled when packets have a variable size
    packetSizes: number[];
    // Frames to skip at the start, and the number of frames to play after that (undefined = all)
    primingFrames: number;
    validFrames?: number;
    audio: Uint8Array;
}

// Reads a Core Audio Format file.
// See https://developer.apple.com/library/archive/documentation/MusicAudio/Reference/CAFSpec/CAF_spec/CAF_spec.html
export function readCaf(data: Uint8Array): CafFile {
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const text = (offset: number): string => String.fromCharCode(...data.subarray(offset, offset + 4));
    const chunks: Map<string, Uint8Array> = new Map();
    let offset = 8;

    if (data.length < offset || text(0) !== 'caff') {
        throw new Error('Not a CAF file');
    }

    while (offset + 12 <= data.length) {
        const start = offset + 12;
        const size = Number(view.getBigInt64(offset + 4));
        // The audio data chunk has size -1 when it runs to the end of the file
        const end = size < 0 ? data.length : Math.min(start + size, data.length);
        chunks.set(text(offset), data.subarray(start, end));
        offset = end;
    }

    const description = chunks.get('desc');
    const audio = chunks.get('data');

    if (!description || description.length < 32 || !audio) {
        throw new Error('Incomplete CAF file');
    }

    const fields = new DataView(description.buffer, description.byteOffset);
    const flags = fields.getUint32(12);
    const caf: CafFile = {
        formatId: String.fromCharCode(...description.subarray(8, 12)),
        sampleRate: fields.getFloat64(0),
        channels: fields.getUint32(24),
        bitsPerChannel: fields.getUint32(28),
        isFloat: (flags & 1) !== 0,
        isLittleEndian: (flags & 2) !== 0,
        bytesPerPacket: fields.getUint32(16),
        cookie: chunks.get('kuki'),
        packetSizes: [],
        primingFrames: 0,
        // The audio is preceded by a 4 byte edit count
        audio: audio.subarray(4),
    };

    const packetTable = chunks.get('pakt');

    if (packetTable && packetTable.length >= 24) {
        readPacketTable(packetTable, caf);
    }

    return caf;
}

function readPacketTable(table: Uint8Array, caf: CafFile): void {
    const view = new DataView(table.buffer, table.byteOffset, table.byteLength);
    const packetCount = Number(view.getBigInt64(0));
    const validFrames = Number(view.getBigInt64(8));
    caf.primingFrames = Math.max(0, view.getInt32(16));
    caf.validFrames = validFrames > 0 ? validFrames : undefined;

    if (caf.bytesPerPacket !== 0) {
        return;
    }

    // Sizes are stored as big-endian base 128 integers, where the high bit means that more bytes follow
    let size = 0;

    for (let i = 24; i < table.length && caf.packetSizes.length < packetCount; i++) {
        size = size * 128 + (table[i] & 0x7f);

        if (table[i] < 0x80) {
            caf.packetSizes.push(size);
            size = 0;
        }
    }
}
