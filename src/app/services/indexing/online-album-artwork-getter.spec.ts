import { IMock, It, Mock, Times } from 'typemoq';
import { LastfmAlbum } from '../../common/api/lastfm/lastfm-album';
import { ImageProcessor } from '../../common/image-processor';
import { Logger } from '../../common/logger';
import { IFileMetadata } from '../../common/metadata/i-file-metadata';
import { OnlineAlbumArtworkGetter } from './online-album-artwork-getter';
import { LastfmApi } from '../../common/api/lastfm/lastfm.api';

describe('OnlineAlbumArtworkGetter', () => {
    let imageProcessorMock: IMock<ImageProcessor>;
    let lastfmApiMock: IMock<LastfmApi>;
    let loggerMock: IMock<Logger>;

    let onlineAlbumArtworkGetter: OnlineAlbumArtworkGetter;

    let lastfmAlbum: LastfmAlbum;

    beforeEach(() => {
        imageProcessorMock = Mock.ofType<ImageProcessor>();
        lastfmApiMock = Mock.ofType<LastfmApi>();
        loggerMock = Mock.ofType<Logger>();

        onlineAlbumArtworkGetter = new OnlineAlbumArtworkGetter(imageProcessorMock.object, lastfmApiMock.object, loggerMock.object);

        lastfmAlbum = new LastfmAlbum();
        lastfmAlbum.imageMega = 'http://images.com/image.png';
    });

    describe('getOnlineArtworkAsync', () => {
        it('aborts the current album request and does not try another artist', async () => {
            const controller = new AbortController();
            const metadata: IMock<IFileMetadata> = Mock.ofType<IFileMetadata>();
            metadata.setup((x) => x.album).returns(() => 'Album');
            metadata.setup((x) => x.albumArtists).returns(() => ['First', 'Second']);
            lastfmApiMock
                .setup((x) => x.getAlbumInfoAsync('First', 'Album', false, 'EN', controller.signal))
                .returns(
                    () =>
                        new Promise((_resolve, reject) => {
                            controller.signal.addEventListener('abort', () => reject(controller.signal.reason));
                        }),
                );

            const result = onlineAlbumArtworkGetter.getOnlineArtworkAsync(metadata.object, controller.signal);
            controller.abort();
            await expect(result).rejects.toMatchObject({ name: 'AbortError' });
            lastfmApiMock.verify((x) => x.getAlbumInfoAsync('Second', 'Album', false, 'EN', It.isAny()), Times.never());
            loggerMock.verify((x) => x.error(It.isAny(), It.isAny(), It.isAny(), It.isAny()), Times.never());
        });

        it('forwards cancellation to an image download', async () => {
            const controller = new AbortController();
            const metadata: IMock<IFileMetadata> = Mock.ofType<IFileMetadata>();
            metadata.setup((x) => x.album).returns(() => 'Album');
            metadata.setup((x) => x.albumArtists).returns(() => ['Artist']);
            lastfmApiMock
                .setup((x) => x.getAlbumInfoAsync('Artist', 'Album', false, 'EN', controller.signal))
                .returns(() => Promise.resolve(lastfmAlbum));
            let started!: () => void;
            const downloadStarted = new Promise<void>((resolve) => (started = resolve));
            imageProcessorMock
                .setup((x) => x.convertOnlineImageToBufferAsync('http://images.com/image.png', controller.signal))
                .returns(
                    () =>
                        new Promise((_resolve, reject) => {
                            controller.signal.addEventListener('abort', () => reject(controller.signal.reason));
                            started();
                        }),
                );

            const result = onlineAlbumArtworkGetter.getOnlineArtworkAsync(metadata.object, controller.signal);
            await downloadStarted;
            controller.abort();
            await expect(result).rejects.toMatchObject({ name: 'AbortError' });
            loggerMock.verify((x) => x.error(It.isAny(), It.isAny(), It.isAny(), It.isAny()), Times.never());
        });

        it('should return undefined if fileMetaData is undefined', async () => {
            // Arrange
            const expectedAlbumArtwork: Buffer = Buffer.from([1, 2, 3]);

            lastfmApiMock
                .setup((x) => x.getAlbumInfoAsync(It.isAnyString(), It.isAnyString(), false, 'EN', It.isAny()))
                .returns(() => Promise.resolve(lastfmAlbum));

            imageProcessorMock
                .setup((x) => x.convertOnlineImageToBufferAsync('http://images.com/image.png', It.isAny()))
                .returns(() => Promise.resolve(expectedAlbumArtwork));

            // Act
            const actualAlbumArtwork: Buffer | undefined = await onlineAlbumArtworkGetter.getOnlineArtworkAsync(undefined);

            // Assert
            expect(actualAlbumArtwork).toBeUndefined();
        });

        it('should return undefined if fileMetaData has artists but no titles', async () => {
            // Arrange
            const expectedAlbumArtwork: Buffer = Buffer.from([1, 2, 3]);

            lastfmApiMock
                .setup((x) => x.getAlbumInfoAsync(It.isAnyString(), It.isAnyString(), false, 'EN', It.isAny()))
                .returns(() => Promise.resolve(lastfmAlbum));

            imageProcessorMock
                .setup((x) => x.convertOnlineImageToBufferAsync('http://images.com/image.png', It.isAny()))
                .returns(() => Promise.resolve(expectedAlbumArtwork));

            const metaDataMock: IMock<IFileMetadata> = Mock.ofType<IFileMetadata>();
            metaDataMock.setup((x) => x.album).returns(() => '');
            metaDataMock.setup((x) => x.title).returns(() => '');
            metaDataMock.setup((x) => x.artists).returns(() => ['Artist 1', 'Artist 2']);
            metaDataMock.setup((x) => x.albumArtists).returns(() => ['Album artist 1', 'Album artist 2']);

            // Act
            const actualAlbumArtwork: Buffer | undefined = await onlineAlbumArtworkGetter.getOnlineArtworkAsync(metaDataMock.object);

            // Assert
            expect(actualAlbumArtwork).toBeUndefined();
        });

        it('should return artwork if fileMetaData has artists and titles', async () => {
            // Arrange
            const expectedAlbumArtwork: Buffer = Buffer.from([1, 2, 3]);

            lastfmApiMock
                .setup((x) => x.getAlbumInfoAsync(It.isAnyString(), It.isAnyString(), false, 'EN', It.isAny()))
                .returns(() => Promise.resolve(lastfmAlbum));

            imageProcessorMock
                .setup((x) => x.convertOnlineImageToBufferAsync('http://images.com/image.png', It.isAny()))
                .returns(() => Promise.resolve(expectedAlbumArtwork));

            const metaDataMock: IMock<IFileMetadata> = Mock.ofType<IFileMetadata>();
            metaDataMock.setup((x) => x.album).returns(() => 'My album title');
            metaDataMock.setup((x) => x.title).returns(() => 'My track title');
            metaDataMock.setup((x) => x.artists).returns(() => ['Artist 1', 'Artist 2']);
            metaDataMock.setup((x) => x.albumArtists).returns(() => ['Album artist 1', 'Album artist 2']);

            // Act
            const actualAlbumArtwork: Buffer | undefined = await onlineAlbumArtworkGetter.getOnlineArtworkAsync(metaDataMock.object);

            // Assert
            expect(actualAlbumArtwork).toBe(expectedAlbumArtwork);
        });

        it('should return artwork if fileMetaData has artists and only a track title', async () => {
            // Arrange
            const expectedAlbumArtwork: Buffer = Buffer.from([1, 2, 3]);

            lastfmApiMock
                .setup((x) => x.getAlbumInfoAsync(It.isAnyString(), It.isAnyString(), false, 'EN', It.isAny()))
                .returns(() => Promise.resolve(lastfmAlbum));

            imageProcessorMock
                .setup((x) => x.convertOnlineImageToBufferAsync('http://images.com/image.png', It.isAny()))
                .returns(() => Promise.resolve(expectedAlbumArtwork));

            const metaDataMock: IMock<IFileMetadata> = Mock.ofType<IFileMetadata>();
            metaDataMock.setup((x) => x.album).returns(() => '');
            metaDataMock.setup((x) => x.title).returns(() => 'My track title');
            metaDataMock.setup((x) => x.artists).returns(() => ['Artist 1', 'Artist 2']);
            metaDataMock.setup((x) => x.albumArtists).returns(() => ['Album artist 1', 'Album artist 2']);

            // Act
            const actualAlbumArtwork: Buffer | undefined = await onlineAlbumArtworkGetter.getOnlineArtworkAsync(metaDataMock.object);

            // Assert
            expect(actualAlbumArtwork).toBe(expectedAlbumArtwork);
        });

        it('should return artwork if fileMetaData has artists and only an album title', async () => {
            // Arrange
            const expectedAlbumArtwork: Buffer = Buffer.from([1, 2, 3]);

            lastfmApiMock
                .setup((x) => x.getAlbumInfoAsync(It.isAnyString(), It.isAnyString(), false, 'EN', It.isAny()))
                .returns(() => Promise.resolve(lastfmAlbum));

            imageProcessorMock
                .setup((x) => x.convertOnlineImageToBufferAsync('http://images.com/image.png', It.isAny()))
                .returns(() => Promise.resolve(expectedAlbumArtwork));

            const metaDataMock: IMock<IFileMetadata> = Mock.ofType<IFileMetadata>();
            metaDataMock.setup((x) => x.album).returns(() => 'My album title');
            metaDataMock.setup((x) => x.title).returns(() => '');
            metaDataMock.setup((x) => x.artists).returns(() => ['Artist 1', 'Artist 2']);
            metaDataMock.setup((x) => x.albumArtists).returns(() => ['Album artist 1', 'Album artist 2']);

            // Act
            const actualAlbumArtwork: Buffer | undefined = await onlineAlbumArtworkGetter.getOnlineArtworkAsync(metaDataMock.object);

            // Assert
            expect(actualAlbumArtwork).toBe(expectedAlbumArtwork);
        });

        it('should return artwork if fileMetaData has titles and only album artists', async () => {
            // Arrange
            const expectedAlbumArtwork: Buffer = Buffer.from([1, 2, 3]);

            lastfmApiMock
                .setup((x) => x.getAlbumInfoAsync(It.isAnyString(), It.isAnyString(), false, 'EN', It.isAny()))
                .returns(() => Promise.resolve(lastfmAlbum));

            imageProcessorMock
                .setup((x) => x.convertOnlineImageToBufferAsync('http://images.com/image.png', It.isAny()))
                .returns(() => Promise.resolve(expectedAlbumArtwork));

            const metaDataMock: IMock<IFileMetadata> = Mock.ofType<IFileMetadata>();
            metaDataMock.setup((x) => x.album).returns(() => 'My album title');
            metaDataMock.setup((x) => x.title).returns(() => 'My track title');
            metaDataMock.setup((x) => x.artists).returns(() => []);
            metaDataMock.setup((x) => x.albumArtists).returns(() => ['Album artist 1', 'Album artist 2']);

            // Act
            const actualAlbumArtwork: Buffer | undefined = await onlineAlbumArtworkGetter.getOnlineArtworkAsync(metaDataMock.object);

            // Assert
            expect(actualAlbumArtwork).toBe(expectedAlbumArtwork);
        });

        it('should return artwork if fileMetaData has titles and only track artists', async () => {
            // Arrange
            const expectedAlbumArtwork: Buffer = Buffer.from([1, 2, 3]);

            lastfmApiMock
                .setup((x) => x.getAlbumInfoAsync(It.isAnyString(), It.isAnyString(), false, 'EN', It.isAny()))
                .returns(() => Promise.resolve(lastfmAlbum));

            imageProcessorMock
                .setup((x) => x.convertOnlineImageToBufferAsync('http://images.com/image.png', It.isAny()))
                .returns(() => Promise.resolve(expectedAlbumArtwork));

            const metaDataMock: IMock<IFileMetadata> = Mock.ofType<IFileMetadata>();
            metaDataMock.setup((x) => x.album).returns(() => 'My album title');
            metaDataMock.setup((x) => x.title).returns(() => 'My track title');
            metaDataMock.setup((x) => x.artists).returns(() => ['Artist 1', 'Artist 2']);
            metaDataMock.setup((x) => x.albumArtists).returns(() => []);

            // Act
            const actualAlbumArtwork: Buffer | undefined = await onlineAlbumArtworkGetter.getOnlineArtworkAsync(metaDataMock.object);

            // Assert
            expect(actualAlbumArtwork).toBe(expectedAlbumArtwork);
        });

        it('should return undefined if converting file to data throws error', async () => {
            // Arrange
            lastfmApiMock
                .setup((x) => x.getAlbumInfoAsync(It.isAnyString(), It.isAnyString(), false, 'EN', It.isAny()))
                .returns(() => Promise.resolve(lastfmAlbum));

            imageProcessorMock
                .setup((x) => x.convertOnlineImageToBufferAsync(It.isAnyString(), It.isAny()))
                .throws(new Error('An error occurred'));

            const metaDataMock: IMock<IFileMetadata> = Mock.ofType<IFileMetadata>();
            metaDataMock.setup((x) => x.album).returns(() => 'My album title');
            metaDataMock.setup((x) => x.title).returns(() => 'My track title');
            metaDataMock.setup((x) => x.artists).returns(() => ['Artist 1', 'Artist 2']);
            metaDataMock.setup((x) => x.albumArtists).returns(() => ['Album artist 1', 'Album artist 2']);

            // Act
            const actualAlbumArtwork: Buffer | undefined = await onlineAlbumArtworkGetter.getOnlineArtworkAsync(metaDataMock.object);

            // Assert
            expect(actualAlbumArtwork).toBeUndefined();
        });

        it('should return undefined if getting online album info throws error', async () => {
            // Arrange
            const expectedAlbumArtwork: Buffer = Buffer.from([1, 2, 3]);

            lastfmApiMock
                .setup((x) => x.getAlbumInfoAsync(It.isAnyString(), It.isAnyString(), false, 'EN', It.isAny()))
                .throws(new Error('An error occurred'));

            imageProcessorMock
                .setup((x) => x.convertOnlineImageToBufferAsync('http://images.com/image.png', It.isAny()))
                .returns(() => Promise.resolve(expectedAlbumArtwork));

            const metaDataMock: IMock<IFileMetadata> = Mock.ofType<IFileMetadata>();
            metaDataMock.setup((x) => x.album).returns(() => 'My album title');
            metaDataMock.setup((x) => x.title).returns(() => 'My track title');
            metaDataMock.setup((x) => x.artists).returns(() => ['Artist 1', 'Artist 2']);
            metaDataMock.setup((x) => x.albumArtists).returns(() => ['Album artist 1', 'Album artist 2']);

            // Act
            const actualAlbumArtwork: Buffer | undefined = await onlineAlbumArtworkGetter.getOnlineArtworkAsync(metaDataMock.object);

            // Assert
            expect(actualAlbumArtwork).toBeUndefined();
        });
    });
});
