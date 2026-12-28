import { OnlineArtistImageGetter } from './online-artist-image-getter';
import { IMock, It, Mock, Times } from 'typemoq';
import { ImageProcessor } from '../../common/image-processor';
import { DownloadServiceBase } from '../download/download.service.base';

describe('OnlineArtistImageGetter', () => {
    let imageProcessorMock: IMock<ImageProcessor>;
    let downloadServiceMock: IMock<DownloadServiceBase>;

    beforeEach(() => {
        imageProcessorMock = Mock.ofType<ImageProcessor>();
        downloadServiceMock = Mock.ofType<DownloadServiceBase>();
    });

    function createSut(): OnlineArtistImageGetter {
        return new OnlineArtistImageGetter(imageProcessorMock.object, downloadServiceMock.object);
    }

    describe('constructor', () => {
        it('should create', () => {
            // Arrange, Act
            const service: OnlineArtistImageGetter = createSut();

            // Assert
            expect(service).toBeDefined();
        });
    });

    describe('getArtistImageAsync', () => {
        it('should get artist image from the download service', async () => {
            // Arrange
            downloadServiceMock.setup((x) => x.getArtistImageUrlsAsync('artist', 'musicBrainzId')).returns(() => Promise.resolve(['thumbnailLink']));
            const service: OnlineArtistImageGetter = createSut();

            // Act
            const artistImage: string = await service.getArtistImageAsync('artist', 'musicBrainzId');

            // Assert
            downloadServiceMock.verify((x) => x.getArtistImageUrlsAsync('artist', 'musicBrainzId'), Times.once());
            expect(artistImage).toEqual('thumbnailLink');
        });
    });

    describe('resizeArtistImageAsync', () => {
        it('should get resized artist image from the download service', async () => {
            // Arrange
            downloadServiceMock.setup((x) => x.getArtistImageUrlsAsync('artist', 'musicBrainzId')).returns(() => Promise.resolve(['thumbnailLink']));
            const artistImageAsBuffer: Buffer = Buffer.from([1, 2, 3]);
            const resizedArtistImageAsBuffer: Buffer = Buffer.from([1, 2, 3]);
            imageProcessorMock
                .setup((x) => x.convertOnlineImageToBufferAsync('thumbnailLink'))
                .returns(() => Promise.resolve(artistImageAsBuffer));
            imageProcessorMock
                .setup((x) => x.toResizedJpegBufferAsync(artistImageAsBuffer, 300, 300, 80))
                .returns(() => Promise.resolve(resizedArtistImageAsBuffer));
            imageProcessorMock.setup((x) => x.convertBufferToImageUrl(resizedArtistImageAsBuffer)).returns(() => 'imageUrl');

            const service: OnlineArtistImageGetter = createSut();

            // Act
            const artistImage: string = await service.getResizedArtistImageAsync('artist', 'musicBrainzId', 300);

            // Assert
            downloadServiceMock.verify((x) => x.getArtistImageUrlsAsync('artist', 'musicBrainzId'), Times.once());
            imageProcessorMock.verify((x) => x.convertOnlineImageToBufferAsync('thumbnailLink'), Times.once());
            imageProcessorMock.verify((x) => x.toResizedJpegBufferAsync(artistImageAsBuffer, 300, 300, 80), Times.once());
            imageProcessorMock.verify((x) => x.convertBufferToImageUrl(resizedArtistImageAsBuffer), Times.once());
            expect(artistImage).toEqual('imageUrl');
        });
    });

    it('should not process an image when none is found', async () => {
        downloadServiceMock.setup((x) => x.getArtistImageUrlsAsync('artist', '')).returns(() => Promise.resolve([]));

        expect(await createSut().getResizedArtistImageAsync('artist', '', 300)).toEqual('');
        imageProcessorMock.verify((x) => x.convertOnlineImageToBufferAsync(It.isAny()), Times.never());
    });
});
