import * as fs from 'fs';
import * as path from 'path';
import { midiToWavAsync } from './midi-to-wav';

// One second of middle C (format 0, 96 ticks per quarter note, 120 BPM)
const midiFile = new Uint8Array([
    0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, 96, 0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, 13, 0, 0x90, 60, 100, 0x81, 0x40, 0x80, 60, 0,
    0, 0xff, 0x2f, 0,
]);

const soundFontPath: string = path.join(__dirname, '../../../../assets/soundfonts/GeneralUser-GS.sf3');

describe('midiToWavAsync', () => {
    // Loading the SoundFont and synthesizing can take longer than the default timeout on slow build machines
    jest.setTimeout(30000);

    beforeEach(() => {
        global.fetch = jest.fn().mockImplementation(async () => ({
            arrayBuffer: async () => new Uint8Array(fs.readFileSync(soundFontPath)).buffer,
        }));
    });

    it('should render audible stereo audio including a tail', async () => {
        // Act
        const [header, audio] = await midiToWavAsync(midiFile);

        // Assert
        expect(new TextDecoder().decode(header.slice(0, 4))).toEqual('RIFF');
        expect(audio.byteLength).toEqual(3 * 44100 * 2 * 2);
        expect(new Int16Array(audio.buffer).some((sample) => Math.abs(sample) > 1000)).toBeTruthy();
    });

    it('should not clip loud music', async () => {
        // Arrange: one second of 40 notes at maximum velocity, on eight channels
        const channels: number[] = [0, 1, 2, 3, 4, 5, 6, 7];
        const notes: number[] = Array.from({ length: 40 }, (_, i) => 40 + i);
        const events: number[] = [
            ...channels.flatMap((channel) => [0, 0xb0 + channel, 7, 127]),
            ...channels.flatMap((channel) => notes.flatMap((note) => [0, 0x90 + channel, note, 127])),
            ...[0x81, 0x40, 0x80, 40, 0],
            ...[0, 0xff, 0x2f, 0],
        ];
        const loudFile = new Uint8Array([...midiFile.slice(0, 18), 0, 0, events.length >> 8, events.length & 0xff, ...events]);

        // Act
        const [, audio] = await midiToWavAsync(loudFile);

        // Assert: only the loudest peak reaches the maximum
        const fullScale: number = new Int16Array(audio.buffer).filter((sample) => Math.abs(sample) >= 32767).length;
        expect(fullScale).toBeGreaterThan(0);
        expect(fullScale).toBeLessThan(5);
    });

    it('should reject data which is not MIDI', async () => {
        await expect(midiToWavAsync(new Uint8Array([1, 2, 3, 4]))).rejects.toThrow();
    });
});
