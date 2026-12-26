import { Injectable, OnDestroy } from '@angular/core';
import * as remote from '@electron/remote';
import { execSync } from 'child_process';
import { ipcRenderer, OpenDialogReturnValue } from 'electron';
import * as os from 'os';
import { Observable, Subject } from 'rxjs';
import { DesktopBase } from './desktop.base';
import { FileAccessBase } from './file-access.base';
import SaveDialogReturnValue = Electron.SaveDialogReturnValue;

@Injectable()
export class Desktop implements DesktopBase, OnDestroy {
    private accentColorChanged: Subject<void> = new Subject();
    private nativeThemeUpdated: Subject<void> = new Subject();
    private readonly accentColorListener = () => this.accentColorChanged.next();
    private readonly nativeThemeListener = () => this.nativeThemeUpdated.next();
    private readonly unloadListener = () => this.dispose();
    private disposed = false;

    public constructor(private fileAccess: FileAccessBase) {
        if (remote.systemPreferences != undefined) {
            remote.systemPreferences.on('accent-color-changed', this.accentColorListener);
        }

        if (remote.nativeTheme != undefined) {
            remote.nativeTheme.on('updated', this.nativeThemeListener);
        }

        if (process.platform === 'linux') {
            ipcRenderer.on('linux-accent-color-changed', this.accentColorListener);
        }
        window.addEventListener('unload', this.unloadListener);
    }

    public ngOnDestroy(): void {
        this.dispose();
    }

    private dispose(): void {
        if (this.disposed) {
            return;
        }
        this.disposed = true;
        remote.systemPreferences?.removeListener('accent-color-changed', this.accentColorListener);
        remote.nativeTheme?.removeListener('updated', this.nativeThemeListener);
        if (process.platform === 'linux') {
            ipcRenderer.removeListener('linux-accent-color-changed', this.accentColorListener);
        }
        window.removeEventListener('unload', this.unloadListener);
    }

    public accentColorChanged$: Observable<void> = this.accentColorChanged.asObservable();
    public nativeThemeUpdated$: Observable<void> = this.nativeThemeUpdated.asObservable();

    public async showSelectFolderDialogAsync(dialogTitle: string, defaultPath?: string): Promise<string> {
        const openDialogReturnValue: OpenDialogReturnValue = await remote.dialog.showOpenDialog({
            title: dialogTitle,
            properties: ['openDirectory'],
            defaultPath,
        });

        if (
            openDialogReturnValue != undefined &&
            openDialogReturnValue.filePaths != undefined &&
            openDialogReturnValue.filePaths.length > 0
        ) {
            return openDialogReturnValue.filePaths[0];
        }

        return '';
    }

    public async showSelectFileDialogAsync(dialogTitle: string, imageExtensions?: string[]): Promise<string> {
        const openDialogReturnValue: OpenDialogReturnValue = await remote.dialog.showOpenDialog({
            title: dialogTitle,
            properties: ['openFile'],
            filters: imageExtensions ? [{ name: 'Images', extensions: imageExtensions.map((x) => x.replace('.', '')) }] : [],
        });

        if (
            openDialogReturnValue != undefined &&
            openDialogReturnValue.filePaths != undefined &&
            openDialogReturnValue.filePaths.length > 0
        ) {
            return openDialogReturnValue.filePaths[0];
        }

        return '';
    }

    public async showSaveFileDialogAsync(dialogTitle: string, defaultPath: string): Promise<string> {
        const saveDialogReturnValue: SaveDialogReturnValue = await remote.dialog.showSaveDialog({
            title: dialogTitle,
            defaultPath: defaultPath,
            filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg'] }],
        });

        return saveDialogReturnValue.filePath ? saveDialogReturnValue.filePath : '';
    }

    public async openLinkAsync(url: string): Promise<void> {
        await remote.shell.openExternal(url);
    }

    public async openPathAsync(path: string): Promise<void> {
        await remote.shell.openPath(path);
    }

    public showFileInDirectory(filePath: string): void {
        if (process.platform === 'linux' && process.env.SNAP != undefined && !this.isInHomeDirectory(filePath)) {
            void remote.shell.openPath(this.fileAccess.getDirectoryPath(filePath)).catch(() => undefined);
            return;
        }

        remote.shell.showItemInFolder(filePath);
    }

    public shouldUseDarkColors(): boolean {
        return remote.nativeTheme.shouldUseDarkColors;
    }

    public getAccentColor(): string {
        if (process.platform === 'linux') {
            return this.getLinuxAccentColor();
        }

        return remote.systemPreferences.getAccentColor();
    }

    public async moveFileToTrashAsync(filePath: string): Promise<void> {
        await remote.shell.trashItem(filePath);
    }

    public getMusicDirectory(): string {
        return remote.app.getPath('music');
    }

    public getApplicationDataDirectory(): string {
        return remote.app.getPath('userData');
    }

    public getBundledTranslationsDirectory(): string {
        return this.fileAccess.joinPath([remote.app.getAppPath(), remote.app.isPackaged ? 'dist' : 'src', 'assets', 'i18n']);
    }

    public setWindowAlwaysOnTop(alwaysOnTop: boolean): void {
        const win = remote.getCurrentWindow();
        win.setAlwaysOnTop(alwaysOnTop);
    }

    private isInHomeDirectory(filePath: string): boolean {
        const homeDirectory = os.homedir();

        if (homeDirectory === '') {
            return false;
        }

        const relativePath = this.fileAccess.getRelativePath(homeDirectory, filePath);

        return relativePath === '' || (!relativePath.startsWith('..') && !this.fileAccess.isAbsolutePath(relativePath));
    }

    /**
     * Gets the accent color on Linux via the Freedesktop Portal D-Bus API.
     * Works on GNOME 42+, KDE Plasma 5.25+, and other compliant desktops.
     * Returns the color as a hex string (e.g. "0078d4ff") matching the Electron format.
     */
    private getLinuxAccentColor(): string {
        try {
            const output = execSync(
                'gdbus call --session --dest org.freedesktop.portal.Desktop ' +
                    '--object-path /org/freedesktop/portal/desktop ' +
                    '--method org.freedesktop.portal.Settings.Read ' +
                    'org.freedesktop.appearance accent-color',
                { timeout: 2000, encoding: 'utf-8' },
            );

            return this.parsePortalAccentColor(output);
        } catch {
            return '';
        }
    }

    /**
     * Parses the D-Bus response format: (<<(double, double, double)>>,)
     * e.g. "(<(0.20784313725490197, 0.5176470588235295, 0.8941176470588236)>,)"
     * Returns hex color string like "3584e4ff" (with alpha appended).
     */
    private parsePortalAccentColor(output: string): string {
        const match = output.match(/([\d.]+),\s*([\d.]+),\s*([\d.]+)/);

        if (match == undefined) {
            return '';
        }

        const r = Math.round(parseFloat(match[1]) * 255);
        const g = Math.round(parseFloat(match[2]) * 255);
        const b = Math.round(parseFloat(match[3]) * 255);

        if (isNaN(r) || isNaN(g) || isNaN(b)) {
            return '';
        }

        const toHex = (n: number): string => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');

        return toHex(r) + toHex(g) + toHex(b) + 'ff';
    }
}
