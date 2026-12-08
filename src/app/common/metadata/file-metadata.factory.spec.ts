import { readMetadata } from '../../../../main/metadata/music-metadata-adapter';
import { FileMetadataFactory } from './file-metadata.factory';

jest.mock('../../../../main/metadata/music-metadata-adapter', () => ({
    readMetadata: jest.fn(),
    updateFile: jest.fn(),
    extendedTagKeys: jest.requireActual('../../../../main/metadata/music-metadata-adapter').extendedTagKeys,
}));

describe('FileMetadataFactory read policies', () => {
    beforeEach(() => {
        jest.resetAllMocks();
        (readMetadata as jest.Mock).mockResolvedValue({ title: 'Loaded title', rating: 0 });
    });

    it.each([undefined, { duration: false }, { duration: false, skipCovers: true }])('forwards options %j', async (options) => {
        const metadata = await new FileMetadataFactory().createAsync('track.mp3', options);

        expect(readMetadata).toHaveBeenCalledWith('track.mp3', options);
        expect(metadata.title).toBe('Loaded title');
    });
});
