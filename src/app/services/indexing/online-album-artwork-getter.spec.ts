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
        it('does not start an image download if cancelled while looking up an album', async () => {
            let complete!: (album: LastfmAlbum) => void;
            let cancelled = false;
            const metadata: IMock<IFileMetadata> = Mock.ofType<IFileMetadata>();
            metadata.setup((x) => x.album).returns(() => 'Album');
            metadata.setup((x) => x.albumArtists).returns(() => ['Artist']);
            lastfmApiMock
                .setup((x) => x.getAlbumInfoAsync('Artist', 'Album', false, 'EN'))
                .returns(() => new Promise((resolve) => (complete = resolve)));

            const result = onlineAlbumArtworkGetter.getOnlineArtworkAsync(metadata.object, () => cancelled);
            cancelled = true;
            complete(lastfmAlbum);

            expect(await result).toBeUndefined();
            imageProcessorMock.verify((x) => x.convertOnlineImageToBufferAsync(It.isAnyString()), Times.never());
        });

        it('finishes an active download without starting another after cancellation', async () => {
            let fail!: (error: Error) => void;
            let cancelled = false;
            const metadata: IMock<IFileMetadata> = Mock.ofType<IFileMetadata>();
            metadata.setup((x) => x.album).returns(() => 'Album');
            metadata.setup((x) => x.albumArtists).returns(() => ['First', 'Second']);
            lastfmApiMock.setup((x) => x.getAlbumInfoAsync('First', 'Album', false, 'EN')).returns(() => Promise.resolve(lastfmAlbum));
            let started!: () => void;
            const downloadStarted = new Promise<void>((resolve) => (started = resolve));
            imageProcessorMock
                .setup((x) => x.convertOnlineImageToBufferAsync('http://images.com/image.png'))
                .returns(
                    () =>
                        new Promise((_resolve, reject) => {
                            fail = reject;
                            started();
                        }),
                );

            const result = onlineAlbumArtworkGetter.getOnlineArtworkAsync(metadata.object, () => cancelled);
            await downloadStarted;
            cancelled = true;
            fail(new Error('download failed'));

            expect(await result).toBeUndefined();
            lastfmApiMock.verify((x) => x.getAlbumInfoAsync('Second', 'Album', false, 'EN'), Times.never());
        });

        it('should return undefined if fileMetaData is undefined', async () => {
            // Arrange
            const expectedAlbumArtwork: Buffer = Buffer.from([1, 2, 3]);

            lastfmApiMock
                .setup((x) => x.getAlbumInfoAsync(It.isAnyString(), It.isAnyString(), false, 'EN'))
                .returns(() => Promise.resolve(lastfmAlbum));

            imageProcessorMock
                .setup((x) => x.convertOnlineImageToBufferAsync('http://images.com/image.png'))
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
                .setup((x) => x.getAlbumInfoAsync(It.isAnyString(), It.isAnyString(), false, 'EN'))
                .returns(() => Promise.resolve(lastfmAlbum));

            imageProcessorMock
                .setup((x) => x.convertOnlineImageToBufferAsync('http://images.com/image.png'))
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
                .setup((x) => x.getAlbumInfoAsync(It.isAnyString(), It.isAnyString(), false, 'EN'))
                .returns(() => Promise.resolve(lastfmAlbum));

            imageProcessorMock
                .setup((x) => x.convertOnlineImageToBufferAsync('http://images.com/image.png'))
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
                .setup((x) => x.getAlbumInfoAsync(It.isAnyString(), It.isAnyString(), false, 'EN'))
                .returns(() => Promise.resolve(lastfmAlbum));

            imageProcessorMock
                .setup((x) => x.convertOnlineImageToBufferAsync('http://images.com/image.png'))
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
                .setup((x) => x.getAlbumInfoAsync(It.isAnyString(), It.isAnyString(), false, 'EN'))
                .returns(() => Promise.resolve(lastfmAlbum));

            imageProcessorMock
                .setup((x) => x.convertOnlineImageToBufferAsync('http://images.com/image.png'))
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
                .setup((x) => x.getAlbumInfoAsync(It.isAnyString(), It.isAnyString(), false, 'EN'))
                .returns(() => Promise.resolve(lastfmAlbum));

            imageProcessorMock
                .setup((x) => x.convertOnlineImageToBufferAsync('http://images.com/image.png'))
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
                .setup((x) => x.getAlbumInfoAsync(It.isAnyString(), It.isAnyString(), false, 'EN'))
                .returns(() => Promise.resolve(lastfmAlbum));

            imageProcessorMock
                .setup((x) => x.convertOnlineImageToBufferAsync('http://images.com/image.png'))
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
                .setup((x) => x.getAlbumInfoAsync(It.isAnyString(), It.isAnyString(), false, 'EN'))
                .returns(() => Promise.resolve(lastfmAlbum));

            imageProcessorMock.setup((x) => x.convertOnlineImageToBufferAsync(It.isAnyString())).throws(new Error('An error occurred'));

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
                .setup((x) => x.getAlbumInfoAsync(It.isAnyString(), It.isAnyString(), false, 'EN'))
                .throws(new Error('An error occurred'));

            imageProcessorMock
                .setup((x) => x.convertOnlineImageToBufferAsync('http://images.com/image.png'))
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
