import { IMock, It, Mock } from 'typemoq';
import { IFileMetadata } from '../../common/metadata/i-file-metadata';
import { AlbumArtworkGetter, AlbumArtworkLookupTimings } from './album-artwork-getter';
import { EmbeddedAlbumArtworkGetter } from './embedded-album-artwork-getter';
import { ExternalAlbumArtworkGetter } from './external-album-artwork-getter';
import { OnlineAlbumArtworkGetter } from './online-album-artwork-getter';

describe('AlbumArtworkGetter', () => {
    let embeddedAlbumArtworkGetterMock: IMock<EmbeddedAlbumArtworkGetter>;
    let externalAlbumArtworkGetterMock: IMock<ExternalAlbumArtworkGetter>;
    let onlineAlbumArtworkGetterMock: IMock<OnlineAlbumArtworkGetter>;
    let settingsStub: any;
    let albumArtworkGetter: AlbumArtworkGetter;

    beforeEach(() => {
        embeddedAlbumArtworkGetterMock = Mock.ofType<EmbeddedAlbumArtworkGetter>();
        externalAlbumArtworkGetterMock = Mock.ofType<ExternalAlbumArtworkGetter>();
        onlineAlbumArtworkGetterMock = Mock.ofType<OnlineAlbumArtworkGetter>();
        settingsStub = { downloadMissingAlbumCovers: true };
        albumArtworkGetter = new AlbumArtworkGetter(
            embeddedAlbumArtworkGetterMock.object,
            externalAlbumArtworkGetterMock.object,
            onlineAlbumArtworkGetterMock.object,
            settingsStub,
        );
    });

    describe('getAlbumArtwork', () => {
        it('records lookup attempts and durations, including an unsuccessful online lookup', async () => {
            const metadata: IMock<IFileMetadata> = Mock.ofType<IFileMetadata>();
            const timings: AlbumArtworkLookupTimings = {
                embeddedMilliseconds: 0,
                externalMilliseconds: 0,
                onlineMilliseconds: 0,
                embeddedFound: 0,
                externalAttempts: 0,
                externalFound: 0,
                onlineAttempts: 0,
                onlineFound: 0,
            };
            const clock = jest.spyOn(performance, 'now');
            clock
                .mockReturnValueOnce(0)
                .mockReturnValueOnce(1)
                .mockReturnValueOnce(2)
                .mockReturnValueOnce(5)
                .mockReturnValueOnce(6)
                .mockReturnValueOnce(13);
            externalAlbumArtworkGetterMock.setup((x) => x.getExternalArtworkAsync(It.isAny())).returns(() => Promise.resolve(undefined));
            onlineAlbumArtworkGetterMock.setup((x) => x.getOnlineArtworkAsync(It.isAny())).returns(() => Promise.resolve(undefined));

            try {
                expect(await albumArtworkGetter.getAlbumArtworkAsync(metadata.object, true, timings)).toBeUndefined();
                expect(timings).toEqual({
                    embeddedMilliseconds: 1,
                    externalMilliseconds: 3,
                    onlineMilliseconds: 7,
                    embeddedFound: 0,
                    externalAttempts: 1,
                    externalFound: 0,
                    onlineAttempts: 1,
                    onlineFound: 0,
                });
            } finally {
                clock.mockRestore();
            }
        });

        it('counts an embedded hit without attempting external or online lookup', async () => {
            const metadata: IMock<IFileMetadata> = Mock.ofType<IFileMetadata>();
            const timings: AlbumArtworkLookupTimings = {
                embeddedMilliseconds: 0,
                externalMilliseconds: 0,
                onlineMilliseconds: 0,
                embeddedFound: 0,
                externalAttempts: 0,
                externalFound: 0,
                onlineAttempts: 0,
                onlineFound: 0,
            };
            const artwork = Buffer.from([1]);
            embeddedAlbumArtworkGetterMock.setup((x) => x.getEmbeddedArtwork(It.isAny())).returns(() => artwork);

            expect(await albumArtworkGetter.getAlbumArtworkAsync(metadata.object, true, timings)).toBe(artwork);
            expect(timings.embeddedFound).toBe(1);
            expect(timings.externalAttempts).toBe(0);
            expect(timings.onlineAttempts).toBe(0);
        });

        it('counts successful external and online lookups separately', async () => {
            const metadata: IMock<IFileMetadata> = Mock.ofType<IFileMetadata>();
            const timings: AlbumArtworkLookupTimings = {
                embeddedMilliseconds: 0,
                externalMilliseconds: 0,
                onlineMilliseconds: 0,
                embeddedFound: 0,
                externalAttempts: 0,
                externalFound: 0,
                onlineAttempts: 0,
                onlineFound: 0,
            };
            const artwork = Buffer.from([1]);
            externalAlbumArtworkGetterMock.setup((x) => x.getExternalArtworkAsync(It.isAny())).returns(() => Promise.resolve(artwork));

            expect(await albumArtworkGetter.getAlbumArtworkAsync(metadata.object, true, timings)).toBe(artwork);
            expect(timings.externalFound).toBe(1);
            expect(timings.onlineAttempts).toBe(0);

            externalAlbumArtworkGetterMock.reset();
            externalAlbumArtworkGetterMock.setup((x) => x.getExternalArtworkAsync(It.isAny())).returns(() => Promise.resolve(undefined));
            onlineAlbumArtworkGetterMock.setup((x) => x.getOnlineArtworkAsync(It.isAny())).returns(() => Promise.resolve(artwork));
            expect(await albumArtworkGetter.getAlbumArtworkAsync(metadata.object, true, timings)).toBe(artwork);
            expect(timings.externalAttempts).toBe(2);
            expect(timings.onlineAttempts).toBe(1);
            expect(timings.onlineFound).toBe(1);
        });

        it('should return embedded artwork when there is embedded artwork', async () => {
            // Arrange
            const expectedAlbumArtwork = Buffer.from([1, 2, 3]);
            const metaDataMock: IMock<IFileMetadata> = Mock.ofType<IFileMetadata>();

            embeddedAlbumArtworkGetterMock.setup((x) => x.getEmbeddedArtwork(It.isAny())).returns(() => expectedAlbumArtwork);

            // Act
            const actualAlbumArtwork: Buffer | undefined = await albumArtworkGetter.getAlbumArtworkAsync(metaDataMock.object, true);

            // Assert
            expect(actualAlbumArtwork).toBe(expectedAlbumArtwork);
        });

        it('should return external artwork when there is no embedded artwork but there is external artwork', async () => {
            // Arrange
            const expectedAlbumArtwork = Buffer.from([1, 2, 3]);
            const metaDataMock: IMock<IFileMetadata> = Mock.ofType<IFileMetadata>();

            embeddedAlbumArtworkGetterMock.setup((x) => x.getEmbeddedArtwork(It.isAny())).returns(() => undefined);
            externalAlbumArtworkGetterMock
                .setup((x) => x.getExternalArtworkAsync(It.isAny()))
                .returns(() => Promise.resolve(expectedAlbumArtwork));

            // Act
            const actualAlbumArtwork: Buffer | undefined = await albumArtworkGetter.getAlbumArtworkAsync(metaDataMock.object, true);

            // Assert
            expect(actualAlbumArtwork).toBe(expectedAlbumArtwork);
        });

        it('should return online artwork when settings require downloading missing covers when there is no embedded and no external artwork but there is online artwork and getOnlineArtwork is true', async () => {
            // Arrange
            const expectedAlbumArtwork = Buffer.from([1, 2, 3]);
            const metaDataMock: IMock<IFileMetadata> = Mock.ofType<IFileMetadata>();

            embeddedAlbumArtworkGetterMock.setup((x) => x.getEmbeddedArtwork(It.isAny())).returns(() => undefined);
            externalAlbumArtworkGetterMock.setup((x) => x.getExternalArtworkAsync(It.isAny())).returns(() => Promise.resolve(undefined));
            onlineAlbumArtworkGetterMock
                .setup((x) => x.getOnlineArtworkAsync(It.isAny()))
                .returns(() => Promise.resolve(expectedAlbumArtwork));

            // Act
            const actualAlbumArtwork: Buffer | undefined = await albumArtworkGetter.getAlbumArtworkAsync(metaDataMock.object, true);

            // Assert
            expect(actualAlbumArtwork).toBe(expectedAlbumArtwork);
        });

        it('should return online artwork when settings require downloading missing covers when there is no embedded and no external artwork but there is online artwork and getOnlineArtwork is false', async () => {
            // Arrange
            const expectedAlbumArtwork = Buffer.from([1, 2, 3]);
            const metaDataMock: IMock<IFileMetadata> = Mock.ofType<IFileMetadata>();

            embeddedAlbumArtworkGetterMock.setup((x) => x.getEmbeddedArtwork(It.isAny())).returns(() => undefined);
            externalAlbumArtworkGetterMock.setup((x) => x.getExternalArtworkAsync(It.isAny())).returns(() => Promise.resolve(undefined));
            onlineAlbumArtworkGetterMock
                .setup((x) => x.getOnlineArtworkAsync(It.isAny()))
                .returns(() => Promise.resolve(expectedAlbumArtwork));

            // Act
            const actualAlbumArtwork: Buffer | undefined = await albumArtworkGetter.getAlbumArtworkAsync(metaDataMock.object, false);

            // Assert
            expect(actualAlbumArtwork).toBeUndefined();
        });

        it('should return undefined when settings do not require downloading missing covers when there is no embedded and no external artwork but there is online artwork and getOnlineArtwork is true', async () => {
            // Arrange
            settingsStub.downloadMissingAlbumCovers = false;

            const expectedAlbumArtwork = Buffer.from([1, 2, 3]);
            const metaDataMock: IMock<IFileMetadata> = Mock.ofType<IFileMetadata>();

            embeddedAlbumArtworkGetterMock.setup((x) => x.getEmbeddedArtwork(It.isAny())).returns(() => undefined);
            externalAlbumArtworkGetterMock.setup((x) => x.getExternalArtworkAsync(It.isAny())).returns(() => Promise.resolve(undefined));
            onlineAlbumArtworkGetterMock
                .setup((x) => x.getOnlineArtworkAsync(It.isAny()))
                .returns(() => Promise.resolve(expectedAlbumArtwork));

            // Act
            const actualAlbumArtwork: Buffer | undefined = await albumArtworkGetter.getAlbumArtworkAsync(metaDataMock.object, true);

            // Assert
            expect(actualAlbumArtwork).toBeUndefined();
        });

        it('should return undefined when settings do not require downloading missing covers when there is no embedded and no external artwork but there is online artwork and getOnlineArtwork is false', async () => {
            // Arrange
            const expectedAlbumArtwork = Buffer.from([1, 2, 3]);
            const metaDataMock: IMock<IFileMetadata> = Mock.ofType<IFileMetadata>();

            embeddedAlbumArtworkGetterMock.setup((x) => x.getEmbeddedArtwork(It.isAny())).returns(() => undefined);
            externalAlbumArtworkGetterMock.setup((x) => x.getExternalArtworkAsync(It.isAny())).returns(() => Promise.resolve(undefined));
            onlineAlbumArtworkGetterMock
                .setup((x) => x.getOnlineArtworkAsync(It.isAny()))
                .returns(() => Promise.resolve(expectedAlbumArtwork));

            // Act
            const actualAlbumArtwork: Buffer | undefined = await albumArtworkGetter.getAlbumArtworkAsync(metaDataMock.object, false);

            // Assert
            expect(actualAlbumArtwork).toBeUndefined();
        });

        it('should return undefined when there is no embedded and no external and no online artwork', async () => {
            // Arrange
            const metaDataMock: IMock<IFileMetadata> = Mock.ofType<IFileMetadata>();

            embeddedAlbumArtworkGetterMock.setup((x) => x.getEmbeddedArtwork(It.isAny())).returns(() => undefined);
            externalAlbumArtworkGetterMock.setup((x) => x.getExternalArtworkAsync(It.isAny())).returns(() => Promise.resolve(undefined));
            onlineAlbumArtworkGetterMock.setup((x) => x.getOnlineArtworkAsync(It.isAny())).returns(() => Promise.resolve(undefined));

            // Act
            const actualAlbumArtwork: Buffer | undefined = await albumArtworkGetter.getAlbumArtworkAsync(metaDataMock.object, true);

            // Assert
            expect(actualAlbumArtwork).toBeUndefined();
        });
    });
});
