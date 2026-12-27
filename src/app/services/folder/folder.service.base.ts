import { Observable } from 'rxjs';
import { FolderModel } from './folder-model';
import { SubfolderModel } from './subfolder-model';
import { ExcludedFolder } from '../../data/entities/excluded-folder';

export abstract class FolderServiceBase {
    public abstract foldersChanged$: Observable<void>;
    public abstract collectionHasFolders: boolean;
    public abstract onFoldersChanged(): void;
    public abstract addFolderAsync(path: string): Promise<void>;
    public abstract getFolders(): FolderModel[];
    public abstract getExcludedFolders(): ExcludedFolder[];
    public abstract addExcludedFolder(folder: FolderModel, path: string): boolean;
    public abstract deleteExcludedFolder(excludedFolder: ExcludedFolder): void;
    public abstract getSubfoldersAsync(
        rootFolder: FolderModel | undefined,
        subfolder: SubfolderModel | undefined,
    ): Promise<SubfolderModel[]>;
    public abstract getSubfolderBreadcrumbs(rootFolder: FolderModel, subfolderPath: string): SubfolderModel[];
    public abstract deleteFolder(folder: FolderModel): void;
    public abstract setFolderVisibility(folder: FolderModel): void;
    public abstract setAllFoldersVisible(): void;
}
