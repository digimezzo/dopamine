const { FolderExclusions } = require('./folder-exclusions');

describe('FolderExclusions', () => {
    it('should not match a sibling that shares a prefix', () => {
        const exclusions = new FolderExclusions(['/music/abc'], false);

        expect(exclusions.isInExcludedDirectory('/music/abc/a.mp3')).toBeTruthy();
        expect(exclusions.isInExcludedDirectory('/music/abc/deep/a.mp3')).toBeTruthy();
        expect(exclusions.isInExcludedDirectory('/music/abcd/a.mp3')).toBeFalsy();
        expect(exclusions.isExcludedDirectory('/music/abcd')).toBeFalsy();
    });

    it('should ignore trailing separators', () => {
        expect(new FolderExclusions(['/music/abc/'], false).isExcludedDirectory('/music/abc')).toBeTruthy();
    });

    it('should respect the case setting', () => {
        expect(new FolderExclusions(['/Music/ABC'], true).isExcludedDirectory('/music/abc')).toBeTruthy();
        expect(new FolderExclusions(['/Music/ABC'], false).isExcludedDirectory('/music/abc')).toBeFalsy();
    });
});
