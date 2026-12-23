import { createHash } from 'crypto';
import { alacFixtures } from './alac-fixtures';
import { alacToWavAsync } from './alac-to-wav';
import { AlacDecoder } from './alac-decoder';
import { readMp4AlacTrack } from './mp4-alac-reader';

describe('AlacDecoder', () => {
    it.each(alacFixtures)('should decode $name like ffmpeg', async ({ file, sha256 }) => {
        const track = readMp4AlacTrack(new Uint8Array(Buffer.from(file, 'base64')))!;

        const wav = await alacToWavAsync(track);

        expect(createHash('sha256').update(wav.subarray(44)).digest('hex')).toEqual(sha256);
    });

    it('should reject a truncated frame', () => {
        const track = readMp4AlacTrack(new Uint8Array(Buffer.from(alacFixtures[0].file, 'base64')))!;
        const decoder = new AlacDecoder(track.cookie);

        expect(() => decoder.decodeFrame(track.frames[0].subarray(0, 20))).toThrow();
    });
});
