/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/strict-boolean-expressions */
/* eslint-disable @typescript-eslint/no-unsafe-return */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { app } from 'electron';
import { FileAccess } from '../io/file-access';
import { DEFAULT_SETTINGS } from './default-settings';

export class SettingsStore {
    private data: Record<string, any> = {};
    private readonly settingsFile: string;

    public constructor(private fileAccess: FileAccess) {
        this.settingsFile = this.fileAccess.combinePath([app.getPath('userData'), 'config.json']);
        this.load();
        this.applyDefaults();
    }

    private load() {
        try {
            if (this.fileAccess.pathExists(this.settingsFile)) {
                const content = this.fileAccess.getFileContentAsString(this.settingsFile);
                if (content.trim().length > 0) {
                    this.data = JSON.parse(content);
                }
            }
        } catch (err) {
            console.error('Failed to load settings:', err);
            this.data = {};
        }
    }

    private applyDefaults() {
        let changed = false;
        if (this.data.searchShortcut === 'Ctrl+KeyS' && !Object.entries(this.data).some(
            ([key, value]) => key.endsWith('Shortcut') && value === DEFAULT_SETTINGS.searchShortcut,
        )) {
            this.data.searchShortcut = DEFAULT_SETTINGS.searchShortcut;
            changed = true;
        }
        if (!('downloadArtistImages' in this.data) && typeof this.data.showArtistImages === 'boolean') {
            this.data.downloadArtistImages = this.data.showArtistImages;
            changed = true;
        }
        if ('downloadArtistInformationFromLastFm' in this.data) {
            if (!('downloadArtistInformation' in this.data)) {
                this.data.downloadArtistInformation = this.data.downloadArtistInformationFromLastFm;
            }
            delete this.data.downloadArtistInformationFromLastFm;
            changed = true;
        }
        if ('artistSortPrefixes' in this.data) {
            if (!('sortPrefixes' in this.data)) {
                this.data.sortPrefixes = this.data.artistSortPrefixes;
            }
            delete this.data.artistSortPrefixes;
            changed = true;
        }
        for (const key of ['ignoreArtistSortPrefixes', 'ignoreAlbumSortPrefixes', 'ignoreGenreSortPrefixes', 'lastFmPassword']) {
            if (key in this.data) {
                delete this.data[key];
                changed = true;
            }
        }
        for (const [key, defaultValue] of Object.entries(DEFAULT_SETTINGS)) {
            if (!(key in this.data)) {
                this.data[key] = defaultValue;
                changed = true;
            }
        }
        if (changed) this.save();
    }

    private save() {
        try {
            const tmpPath = `${this.settingsFile}.tmp`;
            this.fileAccess.writeToFile(tmpPath, JSON.stringify(this.data, null, 2));
            this.fileAccess.renameFileOrDirectory(tmpPath, this.settingsFile);
        } catch (err) {
            console.error('Failed to save settings:', err);
        }
    }

    public get<T = any>(key: string): T {
        return this.data[key] as T;
    }

    public set<T = any>(key: string, value: T): void {
        this.data[key] = value;
        this.save();
    }

    public getAll(): Record<string, any> {
        return { ...this.data };
    }
}
