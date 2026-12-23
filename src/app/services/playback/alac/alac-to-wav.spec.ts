import { readMp4AlacTrack } from './mp4-alac-reader';
import { AlacSource } from './alac-source';

describe('ALAC', () => {
    describe('canContainAlac', () => {
        it('should be true only for m4a files', () => {
            expect(AlacSource.canContainAlac('file:///a/b.M4A')).toBeTruthy();
            expect(AlacSource.canContainAlac('file:///a/b.flac')).toBeFalsy();
        });
    });

    describe('readMp4AlacTrack', () => {
        it('should return undefined for data without an ALAC track', () => {
            expect(readMp4AlacTrack(new Uint8Array([0, 0, 0, 8, 109, 111, 111, 118]))).toBeUndefined();
            expect(readMp4AlacTrack(new Uint8Array(0))).toBeUndefined();
        });
    });
});
