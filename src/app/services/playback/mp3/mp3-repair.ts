const MPEG_1 = 3;
const MPEG_2 = 2;
const LAYER_3 = 1;
const SINGLE_CHANNEL = 3;
const MPEG_1_KILOBITS = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const MPEG_2_KILOBITS = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
const MPEG_1_SAMPLE_RATES = [44100, 48000, 32000];

interface Frame {
    length: number;
    // Has the same value for all frames of a file
    format: string;
}

// Chromium stops at damaged data which looks like a frame with another sample rate or number of channels.
// Returns the parts of an MP3 file without the damaged data in between, or undefined if there is nothing to repair.
export function repairMp3(data: Uint8Array): Uint8Array[] | undefined {
    const audioStart: number = getAudioStart(data);
    const parts: Uint8Array[] = [];
    let format: string | undefined;
    let partStart: number | undefined;
    let offset: number = audioStart;

    while (offset < data.length) {
        const frame: Frame | undefined = readFrame(data, offset);
        let isValid: boolean = frame != undefined && frame.format === (format ?? frame.format);

        if (isValid && partStart == undefined) {
            // Other data can look like a frame, so the first frame must be followed by another one.
            isValid = readFrame(data, offset + frame!.length)?.format === frame!.format;
        }

        if (isValid) {
            format = frame!.format;
            partStart ??= offset;
            offset += frame!.length;
        } else {
            if (partStart != undefined) {
                parts.push(data.subarray(partStart, offset));
                partStart = undefined;
            }

            offset++;
        }
    }

    if (partStart != undefined) {
        parts.push(data.subarray(partStart));
    }

    const validLength: number = parts.reduce((length, part) => length + part.length, 0);

    // If most of the data isn't valid, this is not a damaged MP3 file but something else.
    return parts.length > 1 && validLength > (data.length - audioStart) / 2 ? parts : undefined;
}

function getAudioStart(data: Uint8Array): number {
    const hasId3v2Tag: boolean = data[0] === 0x49 && data[1] === 0x44 && data[2] === 0x33;

    return hasId3v2Tag ? 10 + ((data[6] << 21) | (data[7] << 14) | (data[8] << 7) | data[9]) : 0;
}

function readFrame(data: Uint8Array, offset: number): Frame | undefined {
    if (offset + 4 > data.length || data[offset] !== 0xff || data[offset + 1] >> 5 !== 0b111) {
        return undefined;
    }

    const version: number = (data[offset + 1] >> 3) & 0b11;
    const layer: number = (data[offset + 1] >> 1) & 0b11;
    const kilobits: number | undefined = (version === MPEG_1 ? MPEG_1_KILOBITS : MPEG_2_KILOBITS)[data[offset + 2] >> 4];
    const sampleRateIndex: number = (data[offset + 2] >> 2) & 0b11;
    const padding: number = (data[offset + 2] >> 1) & 1;
    const isMono: boolean = data[offset + 3] >> 6 === SINGLE_CHANNEL;

    if (version === 1 || layer !== LAYER_3 || kilobits == undefined || kilobits === 0 || sampleRateIndex === 3) {
        return undefined;
    }

    const sampleRate: number = MPEG_1_SAMPLE_RATES[sampleRateIndex] / (version === MPEG_1 ? 1 : version === MPEG_2 ? 2 : 4);

    return {
        length: Math.floor(((version === MPEG_1 ? 144000 : 72000) * kilobits) / sampleRate) + padding,
        format: `${sampleRate} ${isMono}`,
    };
}
