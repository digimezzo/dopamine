/*
 * ALAC (Apple Lossless) decoder.
 *
 * TypeScript port of the decoder in Apple's reference implementation, https://github.com/macosforge/alac (codec folder):
 * ALACDecoder.cpp, ag_dec.c, dp_dec.c, matrix_dec.c and ALACBitUtilities.c.
 *
 * Copyright (c) 2011 Apple Inc. All rights reserved.
 * Licensed under the Apache License, Version 2.0, see ./LICENSE-APACHE.
 *
 * Modified for Dopamine: translated from C/C++ to TypeScript and restructured.
 */

// Frame decoding (ALACDecoder.cpp) and stereo un-mixing (matrix_dec.c)
import { AlacBitReader } from './alac-bit-reader';
import { decodeResiduals } from './alac-golomb';
import { reconstructSamples } from './alac-predictor';

const enum ElementType {
    SingleChannel = 0,
    ChannelPair = 1,
    LowFrequency = 3,
    DataStream = 4,
    Fill = 6,
    End = 7,
}

export interface AlacConfig {
    frameLength: number;
    bitDepth: number;
    pb: number;
    mb: number;
    kb: number;
    numChannels: number;
    sampleRate: number;
}

export interface AlacFrame {
    // One array per channel, holding signed integers of the configured bit depth
    channels: Int32Array[];
    numSamples: number;
}

interface PredictorSettings {
    mode: number;
    denominatorShift: number;
    pbFactor: number;
    coefficients: Int16Array;
}

export class AlacDecoder {
    public readonly config: AlacConfig;
    private residuals: Int32Array;
    private output: Int32Array[];
    private bits: AlacBitReader = new AlacBitReader();

    // The cookie is the 24 byte ALACSpecificConfig
    public constructor(cookie: Uint8Array) {
        this.config = parseConfig(cookie);
        this.residuals = new Int32Array(this.config.frameLength);
        this.output = Array.from({ length: this.config.numChannels }, () => new Int32Array(this.config.frameLength));
    }

    // The returned arrays are reused: they are only valid until the next call.
    public decodeFrame(data: Uint8Array): AlacFrame {
        const bits = this.bits;
        const channels = this.output;
        bits.load(data);
        let numSamples = this.config.frameLength;
        let channel = 0;

        while (channel < channels.length) {
            if (bits.position >= bits.end) {
                throw new Error('Unexpected end of ALAC frame');
            }

            const type: number = bits.read(3);

            if (type === ElementType.End) {
                break;
            } else if (type === ElementType.DataStream) {
                skipDataStreamElement(bits);
            } else if (type === ElementType.Fill) {
                skipFillElement(bits);
            } else if (type === ElementType.SingleChannel || type === ElementType.LowFrequency) {
                numSamples = this.decodeElement(bits, [channels[channel]]);
                channel++;
            } else if (type === ElementType.ChannelPair) {
                if (channel + 2 > channels.length) {
                    break;
                }

                numSamples = this.decodeElement(bits, [channels[channel], channels[channel + 1]]);
                channel += 2;
            } else {
                throw new Error(`Unsupported ALAC element: ${type}`);
            }
        }

        // Channels which the frame didn't contain are silent
        for (; channel < channels.length; channel++) {
            channels[channel].fill(0);
        }

        return { channels: channels.map((samples) => samples.subarray(0, numSamples)), numSamples };
    }

    // Decodes a single channel or a channel pair into the given arrays and returns the number of samples
    private decodeElement(bits: AlacBitReader, output: Int32Array[]): number {
        const { frameLength, bitDepth } = this.config;
        const isPair = output.length === 2;

        bits.skip(4); // element instance tag

        if (bits.read(12) !== 0) {
            throw new Error('Invalid ALAC element header');
        }

        const isPartialFrame = bits.read(1) === 1;
        const bytesShifted = bits.read(2);
        const isUncompressed = bits.read(1) === 1;
        const numSamples = isPartialFrame ? bits.read(32) : frameLength;

        if (bytesShifted === 3 || numSamples > frameLength) {
            throw new Error('Invalid ALAC element header');
        }

        // Mixing a pair needs one extra bit
        const sampleBits = bitDepth - bytesShifted * 8 + (isPair ? 1 : 0);

        if (isUncompressed) {
            const rawBits = isPair ? bitDepth : sampleBits;

            for (let i = 0; i < numSamples; i++) {
                for (const samples of output) {
                    samples[i] = (bits.read(rawBits) << (32 - rawBits)) >> (32 - rawBits);
                }
            }

            bits.checkBounds();

            return numSamples;
        }

        if (sampleBits > 32) {
            throw new Error('Unsupported ALAC sample size');
        }

        const mixBits = bits.read(8);
        const mixResidual = (bits.read(8) << 24) >> 24;
        const settings = output.map(() => readPredictorSettings(bits));

        // The low bytes are stored uncompressed, ahead of the residuals
        const shift = bytesShifted * 8;
        const shiftedPosition = bits.position;
        bits.skip(shift * output.length * numSamples);

        for (let c = 0; c < output.length; c++) {
            this.decodeChannel(bits, settings[c], output[c], numSamples, sampleBits);
        }

        if (isPair && mixResidual !== 0) {
            unmix(output[0], output[1], numSamples, mixBits, mixResidual);
        }

        if (shift !== 0) {
            appendLowBytes(bits.data, shiftedPosition, shift, output, numSamples);
        }

        return numSamples;
    }

    private decodeChannel(
        bits: AlacBitReader,
        settings: PredictorSettings,
        output: Int32Array,
        numSamples: number,
        sampleBits: number,
    ): void {
        const { mb, pb, kb } = this.config;
        const { mode, denominatorShift, pbFactor, coefficients } = settings;

        decodeResiduals(bits, { mb, pb: Math.floor((pb * pbFactor) / 4), kb }, this.residuals, numSamples, sampleBits);

        if (mode !== 0) {
            // An extra first order pass
            reconstructSamples(this.residuals, this.residuals, numSamples, coefficients, 31, sampleBits, 0);
        }

        reconstructSamples(this.residuals, output, numSamples, coefficients, coefficients.length, sampleBits, denominatorShift);
    }
}

function parseConfig(cookie: Uint8Array): AlacConfig {
    if (cookie.length < 24) {
        throw new Error('Invalid ALAC configuration');
    }

    const view = new DataView(cookie.buffer, cookie.byteOffset, cookie.byteLength);

    const config: AlacConfig = {
        frameLength: view.getUint32(0),
        bitDepth: view.getUint8(5),
        pb: view.getUint8(6),
        mb: view.getUint8(7),
        kb: view.getUint8(8),
        numChannels: view.getUint8(9),
        sampleRate: view.getUint32(20),
    };

    const compatibleVersion = view.getUint8(4);

    if (compatibleVersion !== 0 || config.frameLength === 0 || config.frameLength > 1 << 20 || config.numChannels === 0) {
        throw new Error('Unsupported ALAC configuration');
    }

    return config;
}

function readPredictorSettings(bits: AlacBitReader): PredictorSettings {
    const mode = bits.read(4);
    const denominatorShift = bits.read(4);
    const pbFactor = bits.read(3);
    const coefficients = new Int16Array(bits.read(5));

    for (let i = 0; i < coefficients.length; i++) {
        coefficients[i] = bits.read(16);
    }

    return { mode, denominatorShift, pbFactor, coefficients };
}

function unmix(u: Int32Array, v: Int32Array, numSamples: number, mixBits: number, mixResidual: number): void {
    for (let i = 0; i < numSamples; i++) {
        const left = (u[i] + v[i] - (Math.imul(mixResidual, v[i]) >> mixBits)) | 0;
        const right = (left - v[i]) | 0;
        u[i] = left;
        v[i] = right;
    }
}

// The low bytes of the channels are interleaved, each of them 8 or 16 bits. As they are a whole number
// of bytes apart, they all have the same bit alignment and fit in a 3 byte window.
function appendLowBytes(data: Uint8Array, position: number, shift: number, output: Int32Array[], numSamples: number): void {
    const stride = (shift * output.length) / 8;
    const right = 24 - shift - (position & 7);
    const mask = (1 << shift) - 1;

    for (let c = 0; c < output.length; c++) {
        const samples = output[c];
        let index = (position + c * shift) >>> 3;

        for (let i = 0; i < numSamples; i++, index += stride) {
            const window = (data[index] << 16) | (data[index + 1] << 8) | data[index + 2];
            samples[i] = (samples[i] << shift) | ((window >>> right) & mask);
        }
    }
}

function skipDataStreamElement(bits: AlacBitReader): void {
    bits.skip(4); // element instance tag
    const isAligned = bits.read(1) === 1;
    let count = bits.read(8);

    if (count === 255) {
        count += bits.read(8);
    }

    if (isAligned) {
        bits.alignToByte();
    }

    bits.skip(count * 8);
    bits.checkBounds();
}

function skipFillElement(bits: AlacBitReader): void {
    let count = bits.read(4);

    if (count === 15) {
        count += bits.read(8) - 1;
    }

    bits.skip(count * 8);
    bits.checkBounds();
}
