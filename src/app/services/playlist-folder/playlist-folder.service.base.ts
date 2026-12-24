import { Observable } from 'rxjs';
import { PlaylistFolderModel } from './playlist-folder-model';

export abstract class PlaylistFolderServiceBase {
    public abstract playlistFoldersChanged$: Observable<void>;
    public abstract createPlaylistFolder(playlistFolderName: string): void;
    public abstract getPlaylistFoldersAsync(): Promise<PlaylistFolderModel[]>;
    public abstract deletePlaylistFolderAsync(playlistFolder: PlaylistFolderModel): Promise<boolean>;
    public abstract renamePlaylistFolder(playlistFolder: PlaylistFolderModel, newName: string): void;
}
