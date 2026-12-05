import { Injectable } from '@angular/core';
import { MetadataReadOptions } from '../../../../main/metadata/music-metadata-adapter';
import { IFileMetadata } from './i-file-metadata';
import { MusicFileMetadata } from './music-file-metadata';
import { FileMetadataFactoryBase } from './file-metadata.factory.base';

@Injectable()
export class FileMetadataFactory implements FileMetadataFactoryBase {
    public async createAsync(path: string, options?: MetadataReadOptions): Promise<IFileMetadata> {
        const fileMetadata: IFileMetadata = new MusicFileMetadata(path);
        await fileMetadata.loadAsync(options);

        return fileMetadata;
    }
}
