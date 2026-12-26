const fs = require('fs-extra');
const os = require('os');
const path = require('path');
const { DirectoryWalker } = require('./directory-walker');
const { FolderExclusions } = require('./folder-exclusions');
const { FileAccess } = require('../common/io/file-access');

describe('DirectoryWalker with exclusions', () => {
    let root;

    beforeEach(() => {
        root = fs.mkdtempSync(path.join(os.tmpdir(), 'exclusions-'));

        for (const file of ['a.mp3', 'abc/b.mp3', 'abc/deep/c.mp3', 'abcd/d.mp3']) {
            fs.outputFileSync(path.join(root, file), '');
        }
    });

    afterEach(() => fs.removeSync(root));

    it('should skip the excluded subtree only', async () => {
        const walker = new DirectoryWalker(new FileAccess({}));
        const exclusions = new FolderExclusions([path.join(root, 'abc')]);

        const result = await walker.getFilesInDirectoryAsync(root, exclusions);

        expect(result.filePaths.map((x) => path.relative(root, x)).sort()).toEqual(['a.mp3', path.join('abcd', 'd.mp3')]);
        expect(result.errors).toEqual([]);
    });
});
