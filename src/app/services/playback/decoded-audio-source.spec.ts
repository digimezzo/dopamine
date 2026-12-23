import log from 'electron-log';
import { cafFixtures } from './caf/caf-fixtures';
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
        it('should be true only for m4a and caf files', () => {
            expect(DecodedAudioSource.mayNeedDecoding('file:///a/b.M4A')).toBeTruthy();
            expect(DecodedAudioSource.mayNeedDecoding('file:///a/b.CAF')).toBeTruthy();
            expect(DecodedAudioSource.mayNeedDecoding('file:///a/b.flac')).toBeFalsy();
        });
    });

    it('should convert CAF files', async () => {
        respondWith(Buffer.from(cafFixtures[0].file, 'base64'));

        expect(await DecodedAudioSource.resolveAsync('file:///a/b.CAF')).toEqual('blob:wav');
    });

    it('should return the original file and log the reason if it cannot be decoded', async () => {
        respondWith(Buffer.alloc(100));

        expect(await DecodedAudioSource.resolveAsync('file:///a/c.caf')).toEqual('file:///a/c.caf');
        expect(log.error).toHaveBeenCalledWith(expect.stringContaining('c.caf'), new Error('Not a CAF file'));
    });
});
