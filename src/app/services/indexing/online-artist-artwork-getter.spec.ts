import { IMock, It, Mock } from 'typemoq';
import { ImageProcessor } from '../../common/image-processor';
import { Logger } from '../../common/logger';
import { OnlineArtistArtworkGetter } from './online-artist-artwork-getter';
import { DownloadServiceBase } from '../download/download.service.base';
import { Constants } from '../../common/application/constants';
import { MusicBrainzApi } from '../../common/api/musicbrainz/musicbrainz.api';

const artist = 'metallica';
const providerMusicBrainzId = '123';
const expectedArtistArtwork: Buffer = Buffer.from([1, 2, 3]);
const imageUrl = 'https://images.com/image.png';

describe('OnlineArtistArtworkGetter', () => {
    let imageProcessorMock: IMock<ImageProcessor>;
    let downloadServiceMock: IMock<DownloadServiceBase>;
    let musicBrainzApiMock: IMock<MusicBrainzApi>;
    let loggerMock: IMock<Logger>;
    let onlineArtistArtworkGetter: OnlineArtistArtworkGetter;

    beforeEach(() => {
        imageProcessorMock = Mock.ofType<ImageProcessor>();
        downloadServiceMock = Mock.ofType<DownloadServiceBase>();
        musicBrainzApiMock = Mock.ofType<MusicBrainzApi>();
        loggerMock = Mock.ofType<Logger>();

        onlineArtistArtworkGetter = new OnlineArtistArtworkGetter(
            imageProcessorMock.object,
            downloadServiceMock.object,
            musicBrainzApiMock.object,
            loggerMock.object,
        );
    });

    describe('getOnlineArtistArtworkAsync', () => {
        it('should find artist image via the download service', async () => {
            // Arrange
            downloadServiceMock.setup((x) => x.getArtistMusicBrainzIdAsync(It.isAnyString())).returns(() => Promise.resolve(providerMusicBrainzId));
            downloadServiceMock.setup((x) => x.getArtistImageUrlsAsync(artist, providerMusicBrainzId)).returns(() => Promise.resolve([imageUrl]));
            imageProcessorMock
                .setup((x) => x.convertOnlineImageToBufferAsync(It.isAnyString()))
                .returns(() => Promise.resolve(expectedArtistArtwork));

            // Act
            const actualArtistArtwork: Buffer | undefined = await onlineArtistArtworkGetter.getOnlineArtworkAsync(artist);

            // Assert
            expect(actualArtistArtwork).toEqual(expectedArtistArtwork);
        });

        it('should use MusicBrainz API as fallback', async () => {
            // Arrange
            downloadServiceMock.setup((x) => x.getArtistMusicBrainzIdAsync(It.isAnyString())).returns(() => Promise.resolve(providerMusicBrainzId));
            downloadServiceMock.setup((x) => x.getArtistImageUrlsAsync(artist, providerMusicBrainzId)).returns(() => Promise.resolve([]));

            const alternativeMusicBrainzId = '456';
            musicBrainzApiMock
                .setup((x) => x.getMusicBrainzIdAsync(It.isAnyString()))
                .returns(() => Promise.resolve(alternativeMusicBrainzId));
            downloadServiceMock.setup((x) => x.getArtistImageUrlsAsync(artist, alternativeMusicBrainzId)).returns(() => Promise.resolve([imageUrl]));
            imageProcessorMock
                .setup((x) => x.convertOnlineImageToBufferAsync(It.isAnyString()))
                .returns(() => Promise.resolve(expectedArtistArtwork));

            // Act
            const actualArtistArtwork: Buffer | undefined = await onlineArtistArtworkGetter.getOnlineArtworkAsync(artist);

            // Assert
            expect(actualArtistArtwork).toEqual(expectedArtistArtwork);
        });

        it('should return empty image if no image was found', async () => {
            // Arrange
            downloadServiceMock.setup((x) => x.getArtistMusicBrainzIdAsync(It.isAnyString())).returns(() => Promise.resolve(providerMusicBrainzId));
            musicBrainzApiMock.setup((x) => x.getMusicBrainzIdAsync(It.isAnyString())).returns(() => Promise.resolve(''));
            downloadServiceMock.setup((x) => x.getArtistImageUrlsAsync(artist, providerMusicBrainzId)).returns(() => Promise.resolve(['']));

            // Act
            const actualArtistArtwork: Buffer | undefined = await onlineArtistArtworkGetter.getOnlineArtworkAsync(artist);

            // Assert
            expect(actualArtistArtwork).toEqual(Constants.emptyImageBuffer);
        });

        it('should return undefined if getting online artist info throws error', async () => {
            // Arrange
            downloadServiceMock.setup((x) => x.getArtistMusicBrainzIdAsync(It.isAnyString())).throws(new Error('An error occurred'));

            // Act
            const actualArtistArtwork: Buffer | undefined = await onlineArtistArtworkGetter.getOnlineArtworkAsync(artist);

            // Assert
            expect(actualArtistArtwork).toBeUndefined();
        });

        it('should return undefined if downloading image throws error', async () => {
            // Arrange
            downloadServiceMock
                .setup((x) => x.getArtistMusicBrainzIdAsync(It.isAnyString()))
                .returns(() => Promise.resolve(providerMusicBrainzId));
            downloadServiceMock.setup((x) => x.getArtistImageUrlsAsync(artist, providerMusicBrainzId)).returns(() => Promise.resolve([imageUrl]));
            imageProcessorMock
                .setup((x) => x.convertOnlineImageToBufferAsync(imageUrl))
                .returns(() => Promise.reject(new Error('Download failed')));

            // Act
            const actualArtistArtwork: Buffer | undefined = await onlineArtistArtworkGetter.getOnlineArtworkAsync(artist);

            // Assert
            expect(actualArtistArtwork).toBeUndefined();
        });

        it('should return undefined if converting file to data throws error', async () => {
            // Arrange
            downloadServiceMock.setup((x) => x.getArtistMusicBrainzIdAsync(It.isAnyString())).returns(() => Promise.resolve(providerMusicBrainzId));
            downloadServiceMock.setup((x) => x.getArtistImageUrlsAsync(artist, providerMusicBrainzId)).returns(() => Promise.resolve([imageUrl]));
            imageProcessorMock.setup((x) => x.convertOnlineImageToBufferAsync(imageUrl)).throws(new Error('An error occurred'));

            // Act
            const actualArtistArtwork: Buffer | undefined = await onlineArtistArtworkGetter.getOnlineArtworkAsync(artist);

            // Assert
            expect(actualArtistArtwork).toBeUndefined();
        });
    });
});
