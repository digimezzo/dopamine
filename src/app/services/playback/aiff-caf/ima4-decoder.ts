// Apple IMA4 (IMA ADPCM, 4 bits per sample). Every channel has its own block of 34 bytes in a packet:
// a 2 byte header with the decoder state, and 64 samples of 4 bits.
export const IMA4_BLOCK_SIZE = 34;
export const IMA4_FRAMES_PER_PACKET = 64;

const MAX_STEP_INDEX = 88;
const STEP_INDEX_CHANGES = [-1, -1, -1, -1, 2, 4, 6, 8];
const STEPS = [
    7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157,
    173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878,
    2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289,
    16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767,
];

// The change of the predictor and the next step index, for every combination of step index and 4 bit code
const DIFFERENCES = new Int32Array(STEPS.length * 16);
const NEXT_STEP_INDEXES = new Uint8Array(STEPS.length * 16);

STEPS.forEach((step, stepIndex) => {
    for (let code = 0; code < 16; code++) {
        let difference = step >> 3;

        if ((code & 4) !== 0) difference += step;
        if ((code & 2) !== 0) difference += step >> 1;
        if ((code & 1) !== 0) difference += step >> 2;

        const entry = stepIndex * 16 + code;
        DIFFERENCES[entry] = (code & 8) !== 0 ? -difference : difference;
        NEXT_STEP_INDEXES[entry] = Math.max(0, Math.min(MAX_STEP_INDEX, stepIndex + STEP_INDEX_CHANGES[code & 7]));
    }
});

const clampToInt16 = (value: number): number => (value < -32768 ? -32768 : value > 32767 ? 32767 : value);

export class Ima4Decoder {
    private predictors: Int32Array;
    private stepIndexes: Int32Array;

    public constructor(private channels: number) {
        this.predictors = new Int32Array(channels);
        this.stepIndexes = new Int32Array(channels);
    }

    // Writes 64 interleaved 16 bit frames to output
    public decodePacket(packet: Uint8Array, output: Int16Array): void {
        for (let channel = 0; channel < this.channels; channel++) {
            const block = channel * IMA4_BLOCK_SIZE;
            const header = (packet[block] << 8) | packet[block + 1];
            const headerPredictor = ((header & 0xff80) << 16) >> 16;
            const headerStepIndex = Math.min(header & 0x7f, MAX_STEP_INDEX);
            let predictor = this.predictors[channel];
            let stepIndex = this.stepIndexes[channel];

            // The header only has the upper 9 bits of the predictor, so keep our more precise value if it matches.
            if (stepIndex !== headerStepIndex || Math.abs(headerPredictor - predictor) > 0x7f) {
                predictor = headerPredictor;
                stepIndex = headerStepIndex;
            }

            let index = channel;

            for (let i = block + 2; i < block + IMA4_BLOCK_SIZE; i++) {
                // The lower 4 bits come first
                let entry = stepIndex * 16 + (packet[i] & 0xf);
                predictor = clampToInt16(predictor + DIFFERENCES[entry]);
                stepIndex = NEXT_STEP_INDEXES[entry];
                output[index] = predictor;
                index += this.channels;

                entry = stepIndex * 16 + (packet[i] >> 4);
                predictor = clampToInt16(predictor + DIFFERENCES[entry]);
                stepIndex = NEXT_STEP_INDEXES[entry];
                output[index] = predictor;
                index += this.channels;
            }

            this.predictors[channel] = predictor;
            this.stepIndexes[channel] = stepIndex;
        }
    }
}
