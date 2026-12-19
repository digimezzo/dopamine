jest.mock('electron', () => ({ app: { getPath: jest.fn(() => '/test-user-data') } }));
jest.mock('fs-extra', () => ({
    existsSync: jest.fn(),
    readFileSync: jest.fn(),
    writeFileSync: jest.fn(),
    renameSync: jest.fn(),
}));

import * as fs from 'fs-extra';
const { FileAccess }: typeof import('../../../../main/common/io/file-access') = require('../../../../main/common/io/file-access.ts');
const { SettingsStore }: typeof import('../../../../main/common/settings/settings-store') = require('../../../../main/common/settings/settings-store.ts');

describe('SettingsStore artist image preferences', () => {
    const existsSync = jest.mocked(fs.existsSync);
    const readFileSync = jest.mocked(fs.readFileSync);
    const writeFileSync = jest.mocked(fs.writeFileSync);

    beforeEach(() => {
        jest.clearAllMocks();
        existsSync.mockReturnValue(true);
    });

    it.each([true, false])('migrates and persists the previous artist image preference %s', (showArtistImages) => {
        readFileSync.mockReturnValue(JSON.stringify({ showArtistImages }));

        const store = new SettingsStore(new FileAccess());

        expect(store.get('downloadArtistImages')).toBe(showArtistImages);
        expect(JSON.parse(String(writeFileSync.mock.calls[0][1])).downloadArtistImages).toBe(showArtistImages);
    });

    it('preserves independent download and display preferences', () => {
        readFileSync.mockReturnValue(JSON.stringify({ showArtistImages: true, downloadArtistImages: false }));

        const store = new SettingsStore(new FileAccess());

        expect(store.get('showArtistImages')).toBe(true);
        expect(store.get('downloadArtistImages')).toBe(false);
    });

    it('defaults downloading and display to disabled for new settings', () => {
        readFileSync.mockReturnValue('{}');

        const store = new SettingsStore(new FileAccess());

        expect(store.get('showArtistImages')).toBe(false);
        expect(store.get('downloadArtistImages')).toBe(false);
    });
});
