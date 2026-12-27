import { needsFrameHeaderRepair, repairFrameHeaders } from './flac-frame-headers';

describe('flac-frame-headers', () => {
    // A mono frame with 192 samples of silence, without sample rate and bit depth in the header
    const createFrame = (): number[] => [0xff, 0xf8, 0x10, 0x00, 0x00, 0x93, 0x00, 0x00, 0x00, 0x00, 0x00];

    it('should detect incomplete frame headers', () => {
        expect(needsFrameHeaderRepair(new Uint8Array([0xff, 0xf8, 0xc0, 0x10]))).toBeTruthy();
        expect(needsFrameHeaderRepair(new Uint8Array([0xff, 0xf8, 0xc9, 0x18]))).toBeFalsy();
    });

    it('should fill in the sample rate and bit depth', () => {
        const frame: number[] = createFrame();
        frame[5] = crc(frame.slice(0, 5), 0x07, 8);
        const data: Uint8Array = withCrc16(frame.slice(0, 9));

        expect(repairFrameHeaders(data, 0, 44100, 16)).toBeTruthy();
        expect(data[2]).toEqual(0x19);
        expect(data[3]).toEqual(0x08);
        expect(data[5]).toEqual(crc(Array.from(data.slice(0, 5)), 0x07, 8));
        expect(crc(Array.from(data), 0x8005, 16)).toEqual(0);
    });

    it('should not change anything for an unsupported sample rate', () => {
        const data: Uint8Array = new Uint8Array(createFrame());

        expect(repairFrameHeaders(data, 0, 12345, 16)).toBeFalsy();
        expect(Array.from(data)).toEqual(createFrame());
    });

    function withCrc16(bytes: number[]): Uint8Array {
        const value: number = crc(bytes, 0x8005, 16);

        return new Uint8Array([...bytes, value >> 8, value & 0xff]);
    }

    function crc(bytes: number[], polynomial: number, bits: number): number {
        let value: number = 0;

        for (const byte of bytes) {
            value ^= byte << (bits - 8);

            for (let bit = 0; bit < 8; bit++) {
                value = (value & (1 << (bits - 1)) ? (value << 1) ^ polynomial : value << 1) & ((1 << bits) - 1);
            }
        }

        return value;
    }
});
