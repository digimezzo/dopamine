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

    describe('SettingsStore keyboard shortcuts', () => {
        it.each([
            { saved: { searchShortcut: 'Ctrl+KeyS' }, expected: 'Ctrl+KeyF' },
            { saved: { searchShortcut: 'Ctrl+KeyS', nextTrackShortcut: 'Ctrl+KeyF' }, expected: 'Ctrl+KeyS' },
        ])('restores search without overwriting another binding in $saved', ({ saved, expected }) => {
            jest.mocked(fs.readFileSync).mockReturnValue(JSON.stringify(saved));
            expect(new SettingsStore(new FileAccess()).get('searchShortcut')).toBe(expected);
        });

        it('adds defaults to existing settings and preserves configured shortcuts on reload', () => {
            jest.mocked(fs.existsSync).mockReturnValue(true);
            jest.mocked(fs.readFileSync).mockReturnValue('{}');
            const store = new SettingsStore(new FileAccess());
            expect(store.get('searchShortcut')).toBe('Ctrl+KeyF');
            expect(store.get('refreshCollectionShortcut')).toBe('F5');
            expect(store.get('skipBackwardShortcut')).toBe('ArrowLeft');
            expect(store.get('skipForwardShortcut')).toBe('ArrowRight');
            expect(store.get('previousTrackShortcut')).toBe('Ctrl+ArrowLeft');
            expect(store.get('nextTrackShortcut')).toBe('Ctrl+ArrowRight');

            store.set('searchShortcut', 'Alt+KeyS');
            store.set('refreshCollectionShortcut', 'Ctrl+KeyR');
            store.set('skipBackwardShortcut', 'Ctrl+ArrowLeft');
            store.set('skipForwardShortcut', 'Ctrl+ArrowRight');
            const writes = jest.mocked(fs.writeFileSync).mock.calls;
            const saved = String(writes[writes.length - 1][1]);
            jest.mocked(fs.readFileSync).mockReturnValue(saved);
            const reloaded = new SettingsStore(new FileAccess());
            expect(reloaded.get('searchShortcut')).toBe('Alt+KeyS');
            expect(reloaded.get('refreshCollectionShortcut')).toBe('Ctrl+KeyR');
            expect(reloaded.get('skipBackwardShortcut')).toBe('Ctrl+ArrowLeft');
            expect(reloaded.get('skipForwardShortcut')).toBe('Ctrl+ArrowRight');
        });
    });

    it.each([true, false])('migrates and persists the previous artist image preference %s', (showArtistImages) => {
        readFileSync.mockReturnValue(JSON.stringify({ showArtistImages }));

        const store = new SettingsStore(new FileAccess());

        expect(store.get('downloadArtistImages')).toBe(showArtistImages);
        expect(JSON.parse(String(writeFileSync.mock.calls[0][1])).downloadArtistImages).toBe(showArtistImages);
    });

    it.each([true, false])('migrates the previous artist information download preference %s', (previousValue) => {
        readFileSync.mockReturnValue(JSON.stringify({ downloadArtistInformationFromLastFm: previousValue }));

        const store = new SettingsStore(new FileAccess());

        expect(store.get('downloadArtistInformation')).toBe(previousValue);
        const saved = JSON.parse(String(writeFileSync.mock.calls[0][1]));
        expect(saved.downloadArtistInformation).toBe(previousValue);
        expect(saved).not.toHaveProperty('downloadArtistInformationFromLastFm');
    });

    it('removes the Last.fm password saved by previous versions and keeps the session', () => {
        readFileSync.mockReturnValue(JSON.stringify({ lastFmPassword: 'secret', lastFmSessionKey: 'session' }));

        new SettingsStore(new FileAccess());

        const saved = String(writeFileSync.mock.calls[0][1]);
        expect(saved).not.toContain('secret');
        expect(JSON.parse(saved).lastFmSessionKey).toBe('session');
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
