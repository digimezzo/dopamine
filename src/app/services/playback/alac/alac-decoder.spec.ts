import { createHash } from 'crypto';
import log from 'electron-log';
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

    it('should play a damaged frame as silence', async () => {
        jest.spyOn(log, 'warn').mockImplementation();
        const { cookie, frames } = readMp4AlacTrack(new Uint8Array(Buffer.from(alacFixtures[0].file, 'base64')))!;
        const frame = frames[0];
        const good = (await alacToWavAsync({ cookie, frames: [frame] })).slice(44);

        const wav = await alacToWavAsync({ cookie, frames: [frame, frame.subarray(0, 20), frame] });

        expect(Buffer.from(wav.subarray(44))).toEqual(Buffer.concat([good, Buffer.alloc(good.length), good]));
        expect(log.warn).toHaveBeenCalledWith(expect.stringContaining('1 of 3'));
    });

    it('should reject a file with only damaged frames', async () => {
        const { cookie, frames } = readMp4AlacTrack(new Uint8Array(Buffer.from(alacFixtures[0].file, 'base64')))!;
        const damaged = frames[0].subarray(0, 20);

        await expect(alacToWavAsync({ cookie, frames: [damaged, damaged] })).rejects.toThrow('Unexpected end of ALAC frame');
    });

    it('should reject a truncated frame', () => {
        const track = readMp4AlacTrack(new Uint8Array(Buffer.from(alacFixtures[0].file, 'base64')))!;
        const decoder = new AlacDecoder(track.cookie);

        expect(() => decoder.decodeFrame(track.frames[0].subarray(0, 20))).toThrow();
    });
});
