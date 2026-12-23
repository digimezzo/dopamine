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

// Zero bytes appended to each frame, so that reading ahead never leaves the buffer
const PADDING = 16;

// Returns the 32 bits starting at the given bit position, as a signed integer
export function peekBits(data: Uint8Array, position: number): number {
    const index = position >>> 3;
    const bit = position & 7;

    return (
        (data[index] << (24 + bit)) |
        (data[index + 1] << (16 + bit)) |
        (data[index + 2] << (8 + bit)) |
        (data[index + 3] << bit) |
        (data[index + 4] >>> (8 - bit))
    );
}

// Reads big-endian bit fields of one frame at a time. Overruns are detected by checkBounds().
export class AlacBitReader {
    public data: Uint8Array = new Uint8Array(PADDING);
    public position: number = 0;
    // The size of the frame in bits
    public end: number = 0;

    public load(frame: Uint8Array): void {
        if (this.data.length < frame.length + PADDING) {
            this.data = new Uint8Array(frame.length * 2 + PADDING);
        }

        this.data.set(frame);
        this.data.fill(0, frame.length, frame.length + PADDING);
        this.position = 0;
        this.end = frame.length * 8;
    }

    // Up to 32 bits, unsigned
    public read(count: number): number {
        const value = count === 0 ? 0 : peekBits(this.data, this.position) >>> (32 - count);
        this.position += count;

        return value;
    }

    public skip(count: number): void {
        this.position += count;
    }

    public alignToByte(): void {
        this.position = Math.ceil(this.position / 8) * 8;
    }

    public checkBounds(): void {
        if (this.position > this.end) {
            throw new Error('Unexpected end of ALAC frame');
        }
    }
}
