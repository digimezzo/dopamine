// A FLAC frame header may leave out the sample rate and bit depth, which then only come from STREAMINFO.
// Chromium stops a few seconds before the end of such files ("PTS is not defined"), so both are filled in.
// The audio data isn't changed.

const SAMPLE_RATE_CODES: Record<number, number> = {
    88200: 1,
    176400: 2,
    192000: 3,
    8000: 4,
    16000: 5,
    22050: 6,
    24000: 7,
    32000: 8,
    44100: 9,
    48000: 10,
    96000: 11,
};
const BIT_DEPTH_CODES: Record<number, number> = { 8: 1, 12: 2, 16: 4, 20: 5, 24: 6, 32: 7 };

function createCrcTable(polynomial: number, bits: number): number[] {
    const topBit: number = 1 << (bits - 1);
    const mask: number = (1 << bits) - 1;

    return Array.from({ length: 256 }, (_, index) => {
        let crc: number = index << (bits - 8);

        for (let bit = 0; bit < 8; bit++) {
            crc = (crc & topBit ? (crc << 1) ^ polynomial : crc << 1) & mask;
        }

        return crc;
    });
}

const CRC8_TABLE: number[] = createCrcTable(0x07, 8);
const CRC16_TABLE: number[] = createCrcTable(0x8005, 16);

const addToCrc16 = (crc: number, byte: number): number => ((crc << 8) & 0xffff) ^ CRC16_TABLE[(crc >> 8) ^ byte];

// Returns the length of the frame header at the given position (without its CRC), or undefined if there is none.
function getHeaderLength(data: Uint8Array, position: number): number | undefined {
    if (data[position] !== 0xff || (data[position + 1] & 0xfe) !== 0xf8) {
        return undefined;
    }

    const blockSizeCode: number = data[position + 2] >> 4;
    const sampleRateCode: number = data[position + 2] & 0x0f;

    // The frame or sample number is encoded like UTF-8
    let numberLength: number = 1;

    if (data[position + 4] >= 0xc0) {
        numberLength = Math.clz32(~data[position + 4] << 24);
    }

    let length: number = 4 + numberLength;
    length += blockSizeCode === 6 ? 1 : blockSizeCode === 7 ? 2 : 0;
    length += sampleRateCode === 12 ? 1 : sampleRateCode === 13 || sampleRateCode === 14 ? 2 : 0;

    let crc: number = 0;

    for (let i = position; i < position + length; i++) {
        crc = CRC8_TABLE[crc ^ data[i]];
    }

    return data[position + length] === crc ? length : undefined;
}

export function needsFrameHeaderRepair(frameStart: Uint8Array): boolean {
    return (
        frameStart.length >= 4 &&
        frameStart[0] === 0xff &&
        (frameStart[1] & 0xfe) === 0xf8 &&
        ((frameStart[2] & 0x0f) === 0 || (frameStart[3] & 0x0e) === 0)
    );
}

// Changes the data in place. Returns false, without changing anything, if this isn't possible.
export function repairFrameHeaders(data: Uint8Array, audioPosition: number, sampleRate: number, bitDepth: number): boolean {
    const sampleRateCode: number | undefined = SAMPLE_RATE_CODES[sampleRate];
    const bitDepthCode: number | undefined = BIT_DEPTH_CODES[bitDepth];

    if (sampleRateCode == undefined || bitDepthCode == undefined || getHeaderLength(data, audioPosition) == undefined) {
        return false;
    }

    // The CRC of a whole frame, including its own CRC, is 0. That tells real frames from false sync codes.
    const starts: number[] = [audioPosition];
    let end: number = audioPosition;
    let crc: number = 0;

    for (let i = audioPosition; i < data.length; i++) {
        if (crc === 0 && i > starts[starts.length - 1] && getHeaderLength(data, i) != undefined) {
            starts.push(i);
        }

        crc = addToCrc16(crc, data[i]);

        if (crc === 0) {
            // Possibly the end of the last frame, which may be followed by other data such as a tag
            end = i + 1;
        }
    }

    for (let frame = 0; frame < starts.length; frame++) {
        const start: number = starts[frame];
        const frameEnd: number = frame + 1 < starts.length ? starts[frame + 1] : end;

        if (frameEnd <= start) {
            continue;
        }

        const headerLength: number = getHeaderLength(data, start)!;

        if ((data[start + 2] & 0x0f) === 0) {
            data[start + 2] |= sampleRateCode;
        }

        if ((data[start + 3] & 0x0e) === 0) {
            data[start + 3] |= bitDepthCode << 1;
        }

        let headerCrc: number = 0;

        for (let i = start; i < start + headerLength; i++) {
            headerCrc = CRC8_TABLE[headerCrc ^ data[i]];
        }

        data[start + headerLength] = headerCrc;

        let frameCrc: number = 0;

        for (let i = start; i < frameEnd - 2; i++) {
            frameCrc = addToCrc16(frameCrc, data[i]);
        }

        data[frameEnd - 2] = frameCrc >> 8;
        data[frameEnd - 1] = frameCrc & 0xff;
    }

    return true;
}
