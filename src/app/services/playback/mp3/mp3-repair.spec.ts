import { repairMp3 } from './mp3-repair';

describe('repairMp3', () => {
    // MPEG 1, 128 kbps, 44100 Hz, stereo
    const frame: Buffer = createFrame(0xfffb9000, 417);
    const garbage: Buffer = Buffer.alloc(100, 0x55);

    function createFrame(header: number, length: number): Buffer {
        const data: Buffer = Buffer.alloc(length);
        data.writeUInt32BE(header);

        return data;
    }

    function repair(...parts: Buffer[]): Buffer | undefined {
        const repaired: Uint8Array[] | undefined = repairMp3(new Uint8Array(Buffer.concat(parts)));

        return repaired && Buffer.concat(repaired);
    }

    it.each([
        ['nothing special', garbage],
        ['a header with another sample rate', createFrame(0xfffb9800, 100)],
        ['a header with another number of channels', createFrame(0xfffb90c0, 100)],
        ['a header which is not followed by a frame', createFrame(0xfffb9000, 100)],
    ])('should remove damaged data which contains %s', (_: string, damagedData: Buffer) => {
        // Other data comes first, because anything which looks like a frame directly after a valid frame is kept.
        expect(repair(frame, frame, garbage, damagedData, frame, frame)).toEqual(Buffer.concat([frame, frame, frame, frame]));
    });

    it('should keep frames with another bitrate, padding or stereo mode', () => {
        // 64 kbps, 128 kbps with padding, joint stereo
        const otherFrames: Buffer[] = [createFrame(0xfffb5000, 208), createFrame(0xfffb9200, 418), createFrame(0xfffb9040, 417)];

        expect(repair(frame, ...otherFrames, garbage, frame, frame)).toEqual(Buffer.concat([frame, ...otherFrames, frame, frame]));
    });

    it.each([
        ['MPEG 2', createFrame(0xfff38000, 208)],
        ['MPEG 2.5', createFrame(0xffe38000, 417)],
    ])('should repair %s files', (_: string, otherFrame: Buffer) => {
        expect(repair(otherFrame, otherFrame, garbage, otherFrame, otherFrame)).toEqual(
            Buffer.concat([otherFrame, otherFrame, otherFrame, otherFrame]),
        );
    });

    it('should leave out the ID3v2 tag of a damaged file', () => {
        const tag: Buffer = Buffer.concat([Buffer.from('49443303000000000168', 'hex'), Buffer.alloc(232, 0xff)]);

        expect(repair(tag, frame, frame, garbage, frame, frame)).toEqual(Buffer.concat([frame, frame, frame, frame]));
    });

    it.each([
        ['is not damaged', [frame, frame, frame]],
        ['has a tag at the end', [frame, frame, Buffer.from('TAG'), garbage]],
        ['continues in another format', [frame, frame, frame, createFrame(0xfffb9400, 384), createFrame(0xfffb9400, 384)]],
        ['mostly contains other data', [frame, frame, Buffer.alloc(3000), frame, frame]],
        ['is not an MP3 file', [garbage]],
        ['is empty', []],
    ])('should return undefined if the file %s', (_: string, parts: Buffer[]) => {
        expect(repair(...parts)).toBeUndefined();
    });
});
