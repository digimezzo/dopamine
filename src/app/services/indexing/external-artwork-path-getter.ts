import { Injectable } from '@angular/core';
import { Constants } from '../../common/application/constants';
import { StringUtils } from '../../common/utils/string-utils';
import { FileAccessBase } from '../../common/io/file-access.base';
import { SettingsBase } from '../../common/settings/settings.base';
import { TrackRepositoryBase } from '../../data/repositories/track-repository.base';

@Injectable()
export class ExternalArtworkPathGetter {
    public constructor(
        private fileAccess: FileAccessBase,
        private trackRepository: TrackRepositoryBase,
        private settings: SettingsBase,
    ) {}

    public async getExternalArtworkPathAsync(audioFilePath: string | undefined): Promise<string> {
        if (StringUtils.isNullOrWhiteSpace(audioFilePath)) {
            return '';
        }

        const directory: string = this.fileAccess.getDirectoryPath(audioFilePath!);
        const filesInDirectory: string[] = await this.fileAccess.getFilesInDirectoryAsync(directory);
        const audioFilePathWithoutExtension: string = this.fileAccess.getFileNameWithoutExtension(audioFilePath!);

        // An image named after the audio file is unambiguous, so it always applies.
        const fileNamePatterns: string[] = Constants.externalCoverArtPatterns.filter((x) => x.includes('%filename%'));
        const fileNameArtworkPath: string = this.findFile(
            filesInDirectory,
            fileNamePatterns.map((x) => StringUtils.replaceAll(x, '%filename%', audioFilePathWithoutExtension)),
        );

        if (fileNameArtworkPath !== '') {
            return fileNameArtworkPath;
        }

        // A folder image only applies if the folder does not mix albums.
        const folderArtworkPath: string = this.findFile(
            filesInDirectory,
            Constants.externalCoverArtPatterns.filter((x) => !x.includes('%filename%')),
        );

        if (folderArtworkPath !== '' && !this.containsMultipleAlbums(directory)) {
            return folderArtworkPath;
        }

        return '';
    }

    private findFile(filePaths: string[], fileNames: string[]): string {
        const lowerCaseFileNames: string[] = fileNames.map((x) => x.toLowerCase());

        return filePaths.find((x) => lowerCaseFileNames.includes(this.fileAccess.getFileName(x).toLowerCase())) ?? '';
    }

    private containsMultipleAlbums(directory: string): boolean {
        const albumKeys: string[] = this.trackRepository
            .getPathsAndAlbumKeysStartingWith(this.settings.albumKeyIndex, directory)
            // The prefix also matches subfolders and siblings such as "Album 2"
            .filter((x) => this.fileAccess.getDirectoryPath(x.path) === directory)
            .map((x) => x.albumKey)
            // Tracks without an album title don't count as a separate album
            .filter((x) => !StringUtils.isNullOrWhiteSpace(x));

        return new Set(albumKeys).size > 1;
    }
}
