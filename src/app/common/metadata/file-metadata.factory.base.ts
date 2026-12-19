import { MetadataReadOptions } from '../../../../main/metadata/music-metadata-adapter';
import { IFileMetadata } from './i-file-metadata';

export abstract class FileMetadataFactoryBase {
    public abstract createAsync(path: string, options?: MetadataReadOptions): Promise<IFileMetadata>;
}
