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

// Adaptive Golomb-Rice decoding of the prediction residuals (ag_dec.c)
import { AlacBitReader, peekBits } from './alac-bit-reader';

const QB_SHIFT = 9;
const QB = 1 << QB_SHIFT;
const MMUL_SHIFT = 2;
const MDEN_SHIFT = QB_SHIFT - MMUL_SHIFT - 1;
const M_OFFSET = 1 << (MDEN_SHIFT - 2);
const BIT_OFFSET = 24;
const MAX_PREFIX = 9;
const MAX_RUN_BITS = 16;
const MAX_MEAN = 0xffff;

export interface AlacGolombParameters {
    // Initial mean
    mb: number;
    // Adaptation speed
    pb: number;
    // Maximum Rice parameter
    kb: number;
}

// This is the hottest loop after the predictor. The read position is kept in a local variable and each
// code is taken from a single 32 bit window: a prefix (at most 8 bits) and a suffix (at most 16) always fit.
export function decodeResiduals(
    bits: AlacBitReader,
    parameters: AlacGolombParameters,
    output: Int32Array,
    count: number,
    sampleBits: number,
): void {
    const { pb, kb } = parameters;
    const { data, end } = bits;
    const windowMask = (1 << kb) - 1;
    let position = bits.position;
    let mb = parameters.mb;
    let zeroMode = 0;
    let index = 0;

    while (index < count) {
        if (position >= end) {
            throw new Error('Unexpected end of ALAC frame');
        }

        let k = 31 - Math.clz32((mb >>> QB_SHIFT) + 3);

        if (k > kb) {
            k = kb;
        }

        let window = peekBits(data, position);
        let prefix = Math.clz32(~window);
        let value: number;

        if (prefix >= MAX_PREFIX) {
            position += MAX_PREFIX;
            value = peekBits(data, position) >>> (32 - sampleBits);
            position += sampleBits;
        } else if (k === 1) {
            value = prefix;
            position += prefix + 1;
        } else {
            const suffix = (window << (prefix + 1)) >>> (32 - k);
            value = prefix * ((1 << k) - 1);

            if (suffix < 2) {
                position += prefix + k;
            } else {
                value += suffix - 1;
                position += prefix + k + 1;
            }
        }

        // The least significant bit is the sign
        const code = (value + zeroMode) >>> 0;
        output[index++] = (code >>> 1) ^ -(code & 1);

        mb = value > MAX_MEAN ? MAX_MEAN : (pb * (value + zeroMode) + mb - ((pb * mb) >>> QB_SHIFT)) | 0;
        zeroMode = 0;

        // A small mean means that a run of zeros follows
        if (mb << MMUL_SHIFT < QB && index < count) {
            k = Math.clz32(mb) - BIT_OFFSET + ((mb + M_OFFSET) >>> MDEN_SHIFT);
            const m = ((1 << k) - 1) & windowMask;
            window = peekBits(data, position);
            prefix = Math.clz32(~window);
            let run: number;

            if (prefix >= MAX_PREFIX) {
                position += MAX_PREFIX;
                run = peekBits(data, position) >>> (32 - MAX_RUN_BITS);
                position += MAX_RUN_BITS;
            } else {
                const suffix = (window << (prefix + 1)) >>> (32 - k);
                run = prefix * m;

                if (suffix < 2) {
                    position += prefix + k;
                } else {
                    run += suffix - 1;
                    position += prefix + k + 1;
                }
            }

            if (index + run > count) {
                throw new Error('Invalid ALAC zero run');
            }

            output.fill(0, index, index + run);
            index += run;
            zeroMode = run >= 0xffff ? 0 : 1;
            mb = 0;
        }
    }

    bits.position = position;
    bits.checkBounds();
}
