import log from 'electron-log';
import * as fs from 'fs-extra';
import * as os from 'os';
import * as path from 'path';
import { PathUtils } from '../../common/utils/path-utils';
import { cafFixtures } from './aiff-caf/caf-fixtures';
import { DecodedAudioSource } from './decoded-audio-source';

describe('DecodedAudioSource', () => {
    const respondWith = (file: Buffer): void => {
        Object.assign(globalThis, {
            fetch: jest.fn().mockResolvedValue({ arrayBuffer: () => Promise.resolve(new Uint8Array(file).buffer) }),
        });
    };

    beforeEach(() => {
        URL.createObjectURL = jest.fn(() => 'blob:wav');
        jest.spyOn(log, 'error').mockImplementation();
    });

    describe('mayNeedDecoding', () => {
        it('should be true only for m4a, m4r, caf, aiff, flac and mp3 files', () => {
            expect(DecodedAudioSource.mayNeedDecoding('file:///a/b.M4A')).toBeTruthy();
            expect(DecodedAudioSource.mayNeedDecoding('file:///a/b.M4R')).toBeTruthy();
            expect(DecodedAudioSource.mayNeedDecoding('file:///a/b.CAF')).toBeTruthy();
            expect(DecodedAudioSource.mayNeedDecoding('file:///a/b.AIF')).toBeTruthy();
            expect(DecodedAudioSource.mayNeedDecoding('file:///a/b.aiff')).toBeTruthy();
            expect(DecodedAudioSource.mayNeedDecoding('file:///a/b.aifc')).toBeTruthy();
            expect(DecodedAudioSource.mayNeedDecoding('file:///a/b.FLAC')).toBeTruthy();
            expect(DecodedAudioSource.mayNeedDecoding('file:///a/b.MP3')).toBeTruthy();
            expect(DecodedAudioSource.mayNeedDecoding('file:///a/b.ogg')).toBeFalsy();
        });
    });

    it('should convert CAF files', async () => {
        respondWith(Buffer.from(cafFixtures[0].file, 'base64'));

        expect(await DecodedAudioSource.resolveAsync('file:///a/b.CAF')).toEqual('blob:wav');
    });

    it('should convert AIFF files', async () => {
        // 1 channel, 16 bits, 44100 Hz, 1 sample
        const chunks = '434f4d4d000000120001000000010010400eac44000000000000' + '53534e440000000a00000000000000000102';
        respondWith(Buffer.from('464f524d0000003041494646' + chunks, 'hex'));

        expect(await DecodedAudioSource.resolveAsync('file:///a/b.aif')).toEqual('blob:wav');
    });

    it('should play FLAC files with an invalid picture from memory, and other FLAC files directly', async () => {
        const folder: string = fs.mkdtempSync(path.join(os.tmpdir(), 'dopamine-flac-'));

        try {
            const invalidUrl: string = PathUtils.createPlayableAudioFilePath(path.join(folder, '50%20 #1.flac'));
            const validUrl: string = PathUtils.createPlayableAudioFilePath(path.join(folder, 'valid.flac'));
            // The only metadata block is an empty picture (0x86) or padding (0x81)
            fs.writeFileSync(path.join(folder, '50%20 #1.flac'), Buffer.from('664c614386000000', 'hex'));
            fs.writeFileSync(path.join(folder, 'valid.flac'), Buffer.from('664c614381000000', 'hex'));

            expect(await DecodedAudioSource.resolveAsync(invalidUrl)).toEqual('blob:wav');
            expect(await DecodedAudioSource.resolveAsync(validUrl)).toEqual(validUrl);
        } finally {
            fs.removeSync(folder);
        }
    });

    it('should play damaged MP3 files from memory, and other MP3 files directly', async () => {
        const frame: Buffer = Buffer.alloc(417);
        frame.writeUInt32BE(0xfffb9000);

        respondWith(Buffer.concat([frame, frame, Buffer.alloc(100), frame, frame]));
        expect(await DecodedAudioSource.resolveAsync('file:///a/damaged.MP3')).toEqual('blob:wav');

        respondWith(Buffer.concat([frame, frame, frame, frame]));
        expect(await DecodedAudioSource.resolveAsync('file:///a/valid.mp3')).toEqual('file:///a/valid.mp3');
    });

    it('should return the original file and log the reason if it cannot be decoded', async () => {
        respondWith(Buffer.alloc(100));

        expect(await DecodedAudioSource.resolveAsync('file:///a/c.caf')).toEqual('file:///a/c.caf');
        expect(log.error).toHaveBeenCalledWith(expect.stringContaining('c.caf'), new Error('Not a CAF file'));
    });
});
