import { MusicBrainzApi } from './musicbrainz.api';

const searchMock = jest.fn();
const clientConstructorMock = jest.fn();

jest.mock('load-esm', () => ({
    loadEsm: jest.fn(() =>
        Promise.resolve({
            MusicBrainzApi: class {
                public constructor(config: unknown) {
                    clientConstructorMock(config);
                }
                public search = searchMock;
            },
        }),
    ),
}));

describe('MusicBrainzApi', () => {
    beforeEach(() => {
        searchMock.mockReset();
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
});
