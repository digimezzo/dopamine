import { RECORDING_TAG_INCLUDES } from 'musicbrainz-api/tags';
import { MusicBrainzApi } from './musicbrainz.api';

const searchMock = jest.fn();
const lookupMock = jest.fn();
const getReleaseGroupCoversMock = jest.fn();
const clientConstructorMock = jest.fn();

jest.mock('load-esm', () => ({
    loadEsm: jest.fn((id: string) =>
        Promise.resolve(
            id === 'musicbrainz-api/tags'
                ? jest.requireActual('musicbrainz-api/tags')
                : {
                      MusicBrainzApi: class {
                          public constructor(config: unknown) {
                              clientConstructorMock(config);
                          }
                          public search = searchMock;
                          public lookup = lookupMock;
                      },
                      CoverArtArchiveApi: class {
                          public getReleaseGroupCovers = getReleaseGroupCoversMock;
                      },
                      // As musicbrainz-api picks it: its client needs dependencies Jest cannot load.
                      findFrontImage: (covers: { images?: { front: boolean; types: string[] }[] } | null) =>
                          covers?.images?.find((image) => image.front) ?? covers?.images?.find((image) => image.types.includes('Front')),
                  },
        ),
    ),
}));

describe('MusicBrainzApi', () => {
    beforeEach(() => {
        searchMock.mockReset();
        lookupMock.mockReset();
        getReleaseGroupCoversMock.mockReset();
        clientConstructorMock.mockReset();
    });

    describe('getMusicBrainzIdAsync', () => {
        it('should search the artist by its normalized and escaped name', async () => {
            // Arrange
            searchMock.mockResolvedValue({ artists: [] });
            const musicBrainzApi = new MusicBrainzApi();

            // Act
            await musicBrainzApi.getMusicBrainzIdAsync(`Guns N' "Roses"`);

            // Assert
            expect(searchMock).toHaveBeenCalledWith('artist', { query: 'artist:"guns n’ \\"roses\\""' });
        });

        it('should return the id of the artist that matches by name', async () => {
            // Arrange
            searchMock.mockResolvedValue({
                artists: [
                    { id: '1', name: 'Queens' },
                    { id: '2', name: 'Queen' },
                ],
            });
            const musicBrainzApi = new MusicBrainzApi();

            // Act
            const musicBrainzId: string = await musicBrainzApi.getMusicBrainzIdAsync('Queen');

            // Assert
            expect(musicBrainzId).toEqual('2');
        });

        it('should return the id of the artist that matches by alias', async () => {
            // Arrange
            searchMock.mockResolvedValue({
                artists: [
                    { id: '1', name: 'Prince', aliases: [{ name: 'The Artist' }] },
                    { id: '2', name: 'Artist' },
                ],
            });
            const musicBrainzApi = new MusicBrainzApi();

            // Act
            const musicBrainzId: string = await musicBrainzApi.getMusicBrainzIdAsync('The Artist');

            // Assert
            expect(musicBrainzId).toEqual('1');
        });

        it('should return an empty id when no artist matches', async () => {
            // Arrange
            searchMock.mockResolvedValue({ artists: [{ id: '1', name: 'Queens' }] });
            const musicBrainzApi = new MusicBrainzApi();

            // Act
            const musicBrainzId: string = await musicBrainzApi.getMusicBrainzIdAsync('Queen');

            // Assert
            expect(musicBrainzId).toEqual('');
        });

        it('should reject when the search fails', async () => {
            // Arrange
            searchMock.mockRejectedValue(new Error('Service Unavailable'));
            const musicBrainzApi = new MusicBrainzApi();

            // Act & Assert
            await expect(musicBrainzApi.getMusicBrainzIdAsync('Queen')).rejects.toThrow('Service Unavailable');
        });

        it('should identify the application and share one client between requests', async () => {
            // Arrange
            searchMock.mockResolvedValue({ artists: [] });
            const musicBrainzApi = new MusicBrainzApi();

            // Act
            await musicBrainzApi.getMusicBrainzIdAsync('Queen');
            await musicBrainzApi.getMusicBrainzIdAsync('Prince');

            // Assert
            expect(clientConstructorMock).toHaveBeenCalledTimes(1);
            expect(clientConstructorMock).toHaveBeenCalledWith(expect.objectContaining({ appName: 'Dopamine' }));
        });
    });

    describe('getRecordingAsync', () => {
        it('should look up the recording with what musicbrainz-api maps to tags', async () => {
            // Arrange
            const recording = { id: 'recording-id', title: 'Title' };
            lookupMock.mockResolvedValue(recording);
            const musicBrainzApi = new MusicBrainzApi();

            // Act
            const result = await musicBrainzApi.getRecordingAsync('recording-id');

            // Assert
            expect(result).toBe(recording);
            expect(lookupMock).toHaveBeenCalledWith('recording', 'recording-id', RECORDING_TAG_INCLUDES);
            expect(RECORDING_TAG_INCLUDES).toEqual(expect.arrayContaining(['releases', 'media', 'artist-rels', 'work-level-rels']));
        });
    });

    describe('getReleaseGroupFrontCoverUrlAsync', () => {
        const image = (front: boolean, types: string[], thumbnails: Record<string, string>) => ({
            front: front,
            types: types,
            image: `https://coverartarchive.org/${types.join('-')}.jpg`,
            thumbnails: thumbnails,
        });

        it('should give the 1200 pixel thumbnail of the front cover', async () => {
            getReleaseGroupCoversMock.mockResolvedValue({
                images: [
                    image(false, ['Back'], { '1200': 'back-1200' }),
                    image(true, ['Front'], { '1200': 'front-1200', large: 'front-large' }),
                ],
            });

            const url = await new MusicBrainzApi().getReleaseGroupFrontCoverUrlAsync('release-group-1');

            expect(url).toEqual('front-1200');
            expect(getReleaseGroupCoversMock).toHaveBeenCalledWith('release-group-1');
        });

        it('should give the original when there is no 1200 pixel thumbnail', async () => {
            getReleaseGroupCoversMock.mockResolvedValue({ images: [image(false, ['Front'], { large: 'front-large' })] });

            expect(await new MusicBrainzApi().getReleaseGroupFrontCoverUrlAsync('release-group-1')).toEqual(
                'https://coverartarchive.org/Front.jpg',
            );
        });

        it.each([
            ['without a front cover', { images: [image(false, ['Back'], {})] }],
            ['without art', null],
        ])('should give nothing for a release group %s', async (_, covers) => {
            getReleaseGroupCoversMock.mockResolvedValue(covers);

            expect(await new MusicBrainzApi().getReleaseGroupFrontCoverUrlAsync('release-group-1')).toBeUndefined();
        });

        it('should reject on an error', async () => {
            getReleaseGroupCoversMock.mockRejectedValueOnce(Object.assign(new Error('Service Unavailable'), { status: 503 }));

            await expect(new MusicBrainzApi().getReleaseGroupFrontCoverUrlAsync('release-group-1')).rejects.toThrow('Service Unavailable');
        });
    });
});
