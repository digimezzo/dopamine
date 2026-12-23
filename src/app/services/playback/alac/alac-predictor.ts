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

// Adaptive FIR prediction (dp_dec.c). All arithmetic wraps at 32 bits and the coefficients at 16 bits, as in the C code.
// This is where most of the decoding time is spent. Like Apple's code, it has unrolled loops for the orders 4 and 8.

// Order 31 means that each sample is only predicted from the previous one
const FIRST_ORDER = 31;

export function reconstructSamples(
    residuals: Int32Array,
    output: Int32Array,
    count: number,
    coefficients: Int16Array,
    order: number,
    sampleBits: number,
    denominatorShift: number,
): void {
    // Sign extends from the sample size
    const extend = 32 - sampleBits;
    output[0] = residuals[0];

    if (order === 0) {
        output.set(residuals.subarray(1, count), 1);
        return;
    }

    const warmUp = order === FIRST_ORDER ? count : Math.min(order + 1, count);
    let previous = output[0];

    for (let i = 1; i < warmUp; i++) {
        previous = ((residuals[i] + previous) << extend) >> extend;
        output[i] = previous;
    }

    if (warmUp === count) {
        return;
    }

    if (order === 4) {
        reconstructOrder4(residuals, output, count, coefficients, extend, denominatorShift);
    } else if (order === 8) {
        reconstructOrder8(residuals, output, count, coefficients, extend, denominatorShift);
    } else {
        reconstructAnyOrder(residuals, output, count, coefficients, order, extend, denominatorShift);
    }
}

function reconstructAnyOrder(
    residuals: Int32Array,
    output: Int32Array,
    count: number,
    coefficients: Int16Array,
    order: number,
    extend: number,
    shift: number,
): void {
    const half = shift > 0 ? 1 << (shift - 1) : 0;

    for (let i = order + 1; i < count; i++) {
        const top = output[i - order - 1];
        let sum = half;

        for (let j = 0; j < order; j++) {
            sum = (sum + Math.imul(coefficients[j], (output[i - 1 - j] - top) | 0)) | 0;
        }

        let error = residuals[i];
        output[i] = ((error + top + (sum >> shift)) << extend) >> extend;

        // Nudge the coefficients towards reducing the error, until it is used up
        if (error > 0) {
            for (let j = order - 1; j >= 0 && error > 0; j--) {
                const difference = (output[i - 1 - j] - top) | 0;
                const sign = (difference >> 31) | (-difference >>> 31);
                coefficients[j] += sign;
                error = (error - Math.imul(order - j, Math.imul(sign, difference) >> shift)) | 0;
            }
        } else if (error < 0) {
            for (let j = order - 1; j >= 0 && error < 0; j--) {
                const difference = (output[i - 1 - j] - top) | 0;
                const sign = (difference >> 31) | (-difference >>> 31);
                coefficients[j] -= sign;
                error = (error - Math.imul(order - j, -Math.imul(sign, difference) >> shift)) | 0;
            }
        }
    }
}

// Same as reconstructAnyOrder, unrolled for order 4 with the coefficients and history in local variables
function reconstructOrder4(
    residuals: Int32Array,
    output: Int32Array,
    count: number,
    coefficients: Int16Array,
    extend: number,
    shift: number,
): void {
    const half = shift > 0 ? 1 << (shift - 1) : 0;
    let c0 = coefficients[0];
    let c1 = coefficients[1];
    let c2 = coefficients[2];
    let c3 = coefficients[3];
    // h0 is the previous sample
    let h0 = output[4];
    let h1 = output[3];
    let h2 = output[2];
    let h3 = output[1];
    let top = output[0];

    for (let i = 5; i < count; i++) {
        const d0 = (h0 - top) | 0;
        const d1 = (h1 - top) | 0;
        const d2 = (h2 - top) | 0;
        const d3 = (h3 - top) | 0;
        const sum = (half + Math.imul(c0, d0) + Math.imul(c1, d1) + Math.imul(c2, d2) + Math.imul(c3, d3)) | 0;
        let error = residuals[i];
        const sample = ((error + top + (sum >> shift)) << extend) >> extend;
        output[i] = sample;

        if (error > 0) {
            const s3 = (d3 >> 31) | (-d3 >>> 31);
            c3 = ((c3 + s3) << 16) >> 16;
            error = (error - (Math.imul(s3, d3) >> shift)) | 0;

            if (error > 0) {
                const s2 = (d2 >> 31) | (-d2 >>> 31);
                c2 = ((c2 + s2) << 16) >> 16;
                error = (error - 2 * (Math.imul(s2, d2) >> shift)) | 0;

                if (error > 0) {
                    const s1 = (d1 >> 31) | (-d1 >>> 31);
                    c1 = ((c1 + s1) << 16) >> 16;
                    error = (error - 3 * (Math.imul(s1, d1) >> shift)) | 0;

                    if (error > 0) {
                        const s0 = (d0 >> 31) | (-d0 >>> 31);
                        c0 = ((c0 + s0) << 16) >> 16;
                    }
                }
            }
        } else if (error < 0) {
            const s3 = (d3 >> 31) | (-d3 >>> 31);
            c3 = ((c3 - s3) << 16) >> 16;
            error = (error - (-Math.imul(s3, d3) >> shift)) | 0;

            if (error < 0) {
                const s2 = (d2 >> 31) | (-d2 >>> 31);
                c2 = ((c2 - s2) << 16) >> 16;
                error = (error - 2 * (-Math.imul(s2, d2) >> shift)) | 0;

                if (error < 0) {
                    const s1 = (d1 >> 31) | (-d1 >>> 31);
                    c1 = ((c1 - s1) << 16) >> 16;
                    error = (error - 3 * (-Math.imul(s1, d1) >> shift)) | 0;

                    if (error < 0) {
                        const s0 = (d0 >> 31) | (-d0 >>> 31);
                        c0 = ((c0 - s0) << 16) >> 16;
                    }
                }
            }
        }

        top = h3;
        h3 = h2;
        h2 = h1;
        h1 = h0;
        h0 = sample;
    }

    coefficients[0] = c0;
    coefficients[1] = c1;
    coefficients[2] = c2;
    coefficients[3] = c3;
}

// Same as reconstructAnyOrder, unrolled for order 8 with the coefficients and history in local variables
function reconstructOrder8(
    residuals: Int32Array,
    output: Int32Array,
    count: number,
    coefficients: Int16Array,
    extend: number,
    shift: number,
): void {
    const half = shift > 0 ? 1 << (shift - 1) : 0;
    let c0 = coefficients[0];
    let c1 = coefficients[1];
    let c2 = coefficients[2];
    let c3 = coefficients[3];
    let c4 = coefficients[4];
    let c5 = coefficients[5];
    let c6 = coefficients[6];
    let c7 = coefficients[7];
    // h0 is the previous sample
    let h0 = output[8];
    let h1 = output[7];
    let h2 = output[6];
    let h3 = output[5];
    let h4 = output[4];
    let h5 = output[3];
    let h6 = output[2];
    let h7 = output[1];
    let top = output[0];

    for (let i = 9; i < count; i++) {
        const d0 = (h0 - top) | 0;
        const d1 = (h1 - top) | 0;
        const d2 = (h2 - top) | 0;
        const d3 = (h3 - top) | 0;
        const d4 = (h4 - top) | 0;
        const d5 = (h5 - top) | 0;
        const d6 = (h6 - top) | 0;
        const d7 = (h7 - top) | 0;
        const sum =
            (half +
                Math.imul(c0, d0) +
                Math.imul(c1, d1) +
                Math.imul(c2, d2) +
                Math.imul(c3, d3) +
                Math.imul(c4, d4) +
                Math.imul(c5, d5) +
                Math.imul(c6, d6) +
                Math.imul(c7, d7)) |
            0;
        let error = residuals[i];
        const sample = ((error + top + (sum >> shift)) << extend) >> extend;
        output[i] = sample;

        if (error > 0) {
            const s7 = (d7 >> 31) | (-d7 >>> 31);
            c7 = ((c7 + s7) << 16) >> 16;
            error = (error - (Math.imul(s7, d7) >> shift)) | 0;

            if (error > 0) {
                const s6 = (d6 >> 31) | (-d6 >>> 31);
                c6 = ((c6 + s6) << 16) >> 16;
                error = (error - 2 * (Math.imul(s6, d6) >> shift)) | 0;

                if (error > 0) {
                    const s5 = (d5 >> 31) | (-d5 >>> 31);
                    c5 = ((c5 + s5) << 16) >> 16;
                    error = (error - 3 * (Math.imul(s5, d5) >> shift)) | 0;

                    if (error > 0) {
                        const s4 = (d4 >> 31) | (-d4 >>> 31);
                        c4 = ((c4 + s4) << 16) >> 16;
                        error = (error - 4 * (Math.imul(s4, d4) >> shift)) | 0;

                        if (error > 0) {
                            const s3 = (d3 >> 31) | (-d3 >>> 31);
                            c3 = ((c3 + s3) << 16) >> 16;
                            error = (error - 5 * (Math.imul(s3, d3) >> shift)) | 0;

                            if (error > 0) {
                                const s2 = (d2 >> 31) | (-d2 >>> 31);
                                c2 = ((c2 + s2) << 16) >> 16;
                                error = (error - 6 * (Math.imul(s2, d2) >> shift)) | 0;

                                if (error > 0) {
                                    const s1 = (d1 >> 31) | (-d1 >>> 31);
                                    c1 = ((c1 + s1) << 16) >> 16;
                                    error = (error - 7 * (Math.imul(s1, d1) >> shift)) | 0;

                                    if (error > 0) {
                                        const s0 = (d0 >> 31) | (-d0 >>> 31);
                                        c0 = ((c0 + s0) << 16) >> 16;
                                    }
                                }
                            }
                        }
                    }
                }
            }
        } else if (error < 0) {
            const s7 = (d7 >> 31) | (-d7 >>> 31);
            c7 = ((c7 - s7) << 16) >> 16;
            error = (error - (-Math.imul(s7, d7) >> shift)) | 0;

            if (error < 0) {
                const s6 = (d6 >> 31) | (-d6 >>> 31);
                c6 = ((c6 - s6) << 16) >> 16;
                error = (error - 2 * (-Math.imul(s6, d6) >> shift)) | 0;

                if (error < 0) {
                    const s5 = (d5 >> 31) | (-d5 >>> 31);
                    c5 = ((c5 - s5) << 16) >> 16;
                    error = (error - 3 * (-Math.imul(s5, d5) >> shift)) | 0;

                    if (error < 0) {
                        const s4 = (d4 >> 31) | (-d4 >>> 31);
                        c4 = ((c4 - s4) << 16) >> 16;
                        error = (error - 4 * (-Math.imul(s4, d4) >> shift)) | 0;

                        if (error < 0) {
                            const s3 = (d3 >> 31) | (-d3 >>> 31);
                            c3 = ((c3 - s3) << 16) >> 16;
                            error = (error - 5 * (-Math.imul(s3, d3) >> shift)) | 0;

                            if (error < 0) {
                                const s2 = (d2 >> 31) | (-d2 >>> 31);
                                c2 = ((c2 - s2) << 16) >> 16;
                                error = (error - 6 * (-Math.imul(s2, d2) >> shift)) | 0;

                                if (error < 0) {
                                    const s1 = (d1 >> 31) | (-d1 >>> 31);
                                    c1 = ((c1 - s1) << 16) >> 16;
                                    error = (error - 7 * (-Math.imul(s1, d1) >> shift)) | 0;

                                    if (error < 0) {
                                        const s0 = (d0 >> 31) | (-d0 >>> 31);
                                        c0 = ((c0 - s0) << 16) >> 16;
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        top = h7;
        h7 = h6;
        h6 = h5;
        h5 = h4;
        h4 = h3;
        h3 = h2;
        h2 = h1;
        h1 = h0;
        h0 = sample;
    }

    coefficients[0] = c0;
    coefficients[1] = c1;
    coefficients[2] = c2;
    coefficients[3] = c3;
    coefficients[4] = c4;
    coefficients[5] = c5;
    coefficients[6] = c6;
    coefficients[7] = c7;
}
