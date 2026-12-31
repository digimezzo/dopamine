import { Injectable } from '@angular/core';
import { ApplicationPaths } from '../../common/application/application-paths';
import { Constants } from '../../common/application/constants';
import { FileFormats } from '../../common/application/file-formats';
import { GuidFactory } from '../../common/guid.factory';
import { Logger } from '../../common/logger';
import { PlaylistFolderModel } from '../playlist-folder/playlist-folder-model';
import { PlaylistModel } from './playlist-model';
import { PlaylistExistsError } from './playlist-exists-error';
import { PlaylistModelFactory } from './playlist-model-factory';
import { FileAccessBase } from '../../common/io/file-access.base';
import { FileValidator } from '../../common/validation/file-validator';
import { DesktopBase } from '../../common/io/desktop.base';
import { StringUtils } from '../../common/utils/string-utils';

@Injectable()
export class PlaylistFileManager {
    private _playlistsParentFolderPath: string = '';

    public constructor(
        private playlistModelFactory: PlaylistModelFactory,
        private guidFactory: GuidFactory,
        private fileValidator: FileValidator,
        private applicationPaths: ApplicationPaths,
        private desktop: DesktopBase,
        private fileAccess: FileAccessBase,
        private logger: Logger,
    ) {
        this.initialize();
    }

    public get playlistsParentFolderPath(): string {
        return this._playlistsParentFolderPath;
    }

    public ensurePlaylistsParentFolderExists(playlistsParentFolder: string): void {
        try {
            this.fileAccess.createFullDirectoryPathIfDoesNotExist(playlistsParentFolder);
        } catch (e: unknown) {
            this.logger.error(e, 'Could not create playlists directory', 'PlaylistFileManager', 'ensurePlaylistsParentFolderExists');
        }
    }

    private initialize(): void {
        let musicDirectory: string = '';

        try {
            musicDirectory = this.desktop.getMusicDirectory();
        } catch (e: unknown) {
            this.logger.error(e, 'Could not access music directory', 'PlaylistFileManager', 'initialize');
        }

        if (!StringUtils.isNullOrWhiteSpace(musicDirectory) && this.fileAccess.pathExists(musicDirectory)) {
            this._playlistsParentFolderPath = this.fileAccess.combinePath([musicDirectory, 'Dopamine', 'Playlists']);
            this.logger.info(
                `Music directory found at '${musicDirectory}'. Saving playlists to '${this._playlistsParentFolderPath}'`,
                'PlaylistFileManager',
                'initialize',
            );
        } else {
            this._playlistsParentFolderPath = this.fileAccess.combinePath([this.desktop.getApplicationDataDirectory(), 'Playlists']);
            this.logger.info(
                `Music directory not found. Saving playlists to '${this._playlistsParentFolderPath}'`,
                'PlaylistFileManager',
                'initialize',
            );
        }
    }

    public async getPlaylistsInPathAsync(path: string): Promise<PlaylistModel[]> {
        const filePathsInPath: string[] = await this.fileAccess.getFilesInDirectoryAsync(path);
        const playlistPaths: string[] = filePathsInPath.filter((x) => this.fileValidator.isSupportedPlaylistFile(x)).sort();

        return playlistPaths.map((playlistPath) =>
            this.playlistModelFactory.create(
                this._playlistsParentFolderPath,
                playlistPath,
                this.getPlaylistImagePaths(playlistPath, filePathsInPath)[0] ?? '',
                this.fileAccess.getFileExtension(playlistPath) === FileFormats.dspl,
            ),
        );
    }

    private getPlaylistImagePaths(playlistPath: string, filePaths: string[]): string[] {
        return filePaths
            .filter((x) => this.fileValidator.isSupportedPlaylistImageFile(x) && this.isPlaylistImageName(playlistPath, x))
            .sort((a, b) => this.fileAccess.getDateModifiedInTicks(b) - this.fileAccess.getDateModifiedInTicks(a));
    }

    private isPlaylistImageName(playlistPath: string, imagePath: string): boolean {
        const playlistPathWithoutExtension: string = this.fileAccess.getPathWithoutExtension(playlistPath);
        const imagePathWithoutExtension: string = this.fileAccess.getPathWithoutExtension(imagePath);

        if (!imagePathWithoutExtension.startsWith(playlistPathWithoutExtension)) {
            return false;
        }

        // Either the name of the playlist, or a name which is created by createPlaylistImage()
        return /^(-[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}-)?$/i.test(
            imagePathWithoutExtension.substring(playlistPathWithoutExtension.length),
        );
    }

    public createPlaylist(playlistFolder: PlaylistFolderModel, playlistName: string): PlaylistModel {
        const playlistPath: string = this.fileAccess.combinePath([playlistFolder.path, `${playlistName}${FileFormats.m3u}`]);
        const newPlaylist: PlaylistModel = this.playlistModelFactory.create(this._playlistsParentFolderPath, playlistPath, '', false);

        if (this.fileAccess.pathExists(playlistPath)) {
            throw new PlaylistExistsError(playlistPath);
        }

        this.fileAccess.createFile(playlistPath);

        return newPlaylist;
    }

    public async deletePlaylistAsync(playlist: PlaylistModel): Promise<void> {
        const imagePaths: string[] = await this.getPlaylistImagePathsAsync(playlist.path);

        for (const path of [playlist.path, ...imagePaths]) {
            await this.fileAccess.deleteFileIfExistsAsync(path);
        }
    }

    public async updatePlaylistAsync(playlist: PlaylistModel, newName: string, newImagePath: string): Promise<void> {
        let playlistPath: string = playlist.path;

        if (newName !== playlist.name) {
            playlistPath = await this.updatePlaylistPathAsync(playlist, newName);
        }

        await this.updatePlaylistImageAsync(playlist.path, playlistPath, newImagePath);
    }

    public async updatePlaylistImageAsync(oldPlaylistPath: string, newPlaylistPath: string, newImagePath: string): Promise<void> {
        const oldImagePaths: string[] = await this.getPlaylistImagePathsAsync(oldPlaylistPath);

        if (newPlaylistPath === oldPlaylistPath && newImagePath === oldImagePaths[0]) {
            return;
        }

        // The new image can be one of the old images, for example if the playlist is renamed. So it must be copied before these are deleted.
        if (newImagePath !== Constants.emptyImage) {
            this.createPlaylistImage(newPlaylistPath, newImagePath);
        }

        for (const oldImagePath of oldImagePaths) {
            await this.fileAccess.deleteFileIfExistsAsync(oldImagePath);
        }
    }

    private async getPlaylistImagePathsAsync(playlistPath: string): Promise<string[]> {
        const filePaths: string[] = await this.fileAccess.getFilesInDirectoryAsync(this.fileAccess.getDirectoryPath(playlistPath));

        return this.getPlaylistImagePaths(playlistPath, filePaths);
    }

    private async updatePlaylistPathAsync(playlist: PlaylistModel, newName: string): Promise<string> {
        const newPlaylistPath: string = this.fileAccess.changeFileName(playlist.path, newName);

        // Renaming replaces an existing file, so the tracks of the other playlist would be lost.
        if (await this.isOtherPlaylistPathAsync(playlist.path, newPlaylistPath)) {
            throw new PlaylistExistsError(newPlaylistPath);
        }

        this.fileAccess.renameFileOrDirectory(playlist.path, newPlaylistPath);

        return newPlaylistPath;
    }

    private async isOtherPlaylistPathAsync(playlistPath: string, newPlaylistPath: string): Promise<boolean> {
        if (newPlaylistPath.toLowerCase() !== playlistPath.toLowerCase()) {
            return this.fileAccess.pathExists(newPlaylistPath);
        }

        // Only the case changes. If the file system ignores case, pathExists() would find the playlist itself.
        const filePaths: string[] = await this.fileAccess.getFilesInDirectoryAsync(this.fileAccess.getDirectoryPath(playlistPath));

        return filePaths.includes(newPlaylistPath);
    }

    private createPlaylistImage(playlistPath: string, selectedImagePath: string): void {
        const playlistImageExtension: string = this.fileAccess.getFileExtension(selectedImagePath).toLowerCase();
        const playlistPathWithoutExtension: string = this.fileAccess.getPathWithoutExtension(playlistPath);
        const newPlaylistImagePath: string = `${playlistPathWithoutExtension}-${this.guidFactory.create()}-${playlistImageExtension}`;
        this.fileAccess.copyFile(selectedImagePath, newPlaylistImagePath);
    }
}
