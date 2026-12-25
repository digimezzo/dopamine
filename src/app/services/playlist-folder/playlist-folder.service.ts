import { Injectable } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { StringUtils } from '../../common/utils/string-utils';
import { TextSanitizer } from '../../common/text-sanitizer';
import { PlaylistFolderModel } from './playlist-folder-model';
import { PlaylistFolderModelFactory } from './playlist-folder-model-factory';
import { PlaylistFolderServiceBase } from './playlist-folder.service.base';
import { PlaylistServiceBase } from '../playlist/playlist.service.base';
import { FileAccessBase } from '../../common/io/file-access.base';
import { PlaylistFileManager } from '../playlist/playlist-file-manager';

@Injectable()
export class PlaylistFolderService implements PlaylistFolderServiceBase {
    private playlistFoldersChanged: Subject<void> = new Subject();

    public constructor(
        private playlistService: PlaylistServiceBase,
        private playlistFolderModelFactory: PlaylistFolderModelFactory,
        private fileAccess: FileAccessBase,
        private textSanitizer: TextSanitizer,
        private playlistFileManager: PlaylistFileManager,
    ) {}

    public playlistFoldersChanged$: Observable<void> = this.playlistFoldersChanged.asObservable();

    public async getPlaylistFoldersAsync(): Promise<PlaylistFolderModel[]> {
        const playlistFolderPaths: string[] = await this.fileAccess.getDirectoriesInDirectoryAsync(
            this.playlistService.playlistsParentFolderPath,
        );
        const playlistFolders: PlaylistFolderModel[] = [];

        playlistFolders.push(this.playlistFolderModelFactory.createUnsorted(this.playlistService.playlistsParentFolderPath));

        for (const playlistFolderPath of playlistFolderPaths) {
            playlistFolders.push(this.playlistFolderModelFactory.create(playlistFolderPath));
        }

        return playlistFolders.sort((a, b) => (a.name.toLowerCase() > b.name.toLowerCase() ? 1 : -1));
    }

    public async deletePlaylistFolderAsync(playlistFolder: PlaylistFolderModel): Promise<boolean> {
        for (const playlist of await this.playlistFileManager.getPlaylistsInPathAsync(playlistFolder.path)) {
            await this.playlistFileManager.deletePlaylistAsync(playlist);
        }

        // The folder can also contain other files, such as songs. These must never be deleted.
        const isFolderDeleted: boolean = await this.fileAccess.deleteDirectoryIfEmptyAsync(playlistFolder.path);

        this.playlistFoldersChanged.next();

        return isFolderDeleted;
    }

    public renamePlaylistFolder(playlistFolder: PlaylistFolderModel, newName: string): void {
        const sanitizedPlaylistFolderName: string = this.textSanitizer.sanitize(newName);
        const newPlaylistFolderPath: string = this.fileAccess.changeFolderName(playlistFolder.path, sanitizedPlaylistFolderName);
        this.fileAccess.renameFileOrDirectory(playlistFolder.path, newPlaylistFolderPath);

        this.playlistFoldersChanged.next();
    }

    public createPlaylistFolder(playlistFolderName: string): void {
        if (StringUtils.isNullOrWhiteSpace(playlistFolderName)) {
            throw new Error(`playlistFolderName is empty`);
        }

        const sanitizedPlaylistFolderName: string = this.textSanitizer.sanitize(playlistFolderName);
        const fullPlaylistFolderDirectoryPath: string = this.fileAccess.combinePath([
            this.playlistService.playlistsParentFolderPath,
            sanitizedPlaylistFolderName,
        ]);

        this.fileAccess.createFullDirectoryPathIfDoesNotExist(fullPlaylistFolderDirectoryPath);

        this.playlistFoldersChanged.next();
    }
}
