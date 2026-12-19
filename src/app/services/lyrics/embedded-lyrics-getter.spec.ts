import { IMock, Mock } from 'typemoq';
import { EmbeddedLyricsGetter } from './embedded-lyrics-getter';
import { MockCreator } from '../../testing/mock-creator';
import { IFileMetadata } from '../../common/metadata/i-file-metadata';
import { LyricsModel } from './lyrics-model';
import { LyricsSourceType } from '../../common/api/lyrics/lyrics-source-type';
import { FileMetadataFactoryBase } from '../../common/metadata/file-metadata.factory.base';
import { LrcLyricsGetter } from './lrc-lyrics-getter';
import { FileAccessBase } from '../../common/io/file-access.base';

describe('EmbeddedLyricsGetter', () => {
    let fileMetadataFactoryMock: IMock<FileMetadataFactoryBase>;
    let lrcLyricsGetter: LrcLyricsGetter;

    beforeEach(() => {
        fileMetadataFactoryMock = Mock.ofType<FileMetadataFactoryBase>();
        lrcLyricsGetter = new LrcLyricsGetter(Mock.ofType<FileAccessBase>().object);
    });

    function createInstance(): EmbeddedLyricsGetter {
        return new EmbeddedLyricsGetter(fileMetadataFactoryMock.object, lrcLyricsGetter);
    }

    describe('constructor', () => {
        it('should create', () => {
            // Arrange, Act
            const instance: EmbeddedLyricsGetter = createInstance();

            // Assert
            expect(instance).toBeDefined();
        });
    });

    describe('getLyricsAsync', () => {
        it('should return the file metadata lyrics if there are any', async () => {
            // Arrange
            const track = MockCreator.createTrackModel('path', 'title', 'artists');
            const metadataMock: IFileMetadata = { lyrics: 'lyrics' } as IFileMetadata;
            fileMetadataFactoryMock
                .setup((x) => x.createAsync(track.path, { duration: false, skipCovers: true }))
                .returns(() => Promise.resolve(metadataMock));
            const instance: EmbeddedLyricsGetter = createInstance();

            // Act
            const lyrics: LyricsModel = await instance.getLyricsAsync(track);

            // Assert
            expect(lyrics.track).toEqual(track);
            expect(lyrics.sourceName).toEqual('');
            expect(lyrics.sourceType).toEqual(LyricsSourceType.embedded);
            expect(lyrics.plainText).toEqual('lyrics');
        });

        it('should normalize carriage return line endings to line feeds', async () => {
            // Arrange
            const track = MockCreator.createTrackModel('path', 'title', 'artists');
            const metadataMock: IFileMetadata = { lyrics: 'line 1\rline 2\r\nline 3\nline 4' } as IFileMetadata;
            fileMetadataFactoryMock
                .setup((x) => x.createAsync(track.path, { duration: false, skipCovers: true }))
                .returns(() => Promise.resolve(metadataMock));
            const instance: EmbeddedLyricsGetter = createInstance();

            // Act
            const lyrics: LyricsModel = await instance.getLyricsAsync(track);

            // Assert
            expect(lyrics.plainText).toEqual('line 1\nline 2\nline 3\nline 4');
        });

        it('should parse embedded LRC lyrics as timed lyrics', async () => {
            // Arrange
            const track = MockCreator.createTrackModel('path', 'title', 'artists');
            const metadataMock: IFileMetadata = { lyrics: '[00:01.25]First line\r\n[00:03.50]Second line' } as IFileMetadata;
            fileMetadataFactoryMock
                .setup((x) => x.createAsync(track.path, { duration: false, skipCovers: true }))
                .returns(() => Promise.resolve(metadataMock));
            const instance: EmbeddedLyricsGetter = createInstance();

            // Act
            const lyrics: LyricsModel = await instance.getLyricsAsync(track);

            // Assert
            expect(lyrics.sourceType).toEqual(LyricsSourceType.embedded);
            expect(lyrics.plainText).toEqual('First line\nSecond line');
            expect(lyrics.textLines).toEqual(['First line', 'Second line']);
            expect(lyrics.startTimeStamps).toEqual([1.25, 3.5]);
        });

        it('should return empty lyrics if there are no metadata lyrics', async () => {
            // Arrange
            const track = MockCreator.createTrackModel('path', 'title', 'artists');
            const metadataMock: IFileMetadata = { lyrics: '' } as IFileMetadata;
            fileMetadataFactoryMock
                .setup((x) => x.createAsync(track.path, { duration: false, skipCovers: true }))
                .returns(() => Promise.resolve(metadataMock));
            const instance: EmbeddedLyricsGetter = createInstance();

            // Act
            const lyrics: LyricsModel = await instance.getLyricsAsync(track);

            // Assert
            expect(lyrics.track).toEqual(track);
            expect(lyrics.sourceName).toEqual('');
            expect(lyrics.sourceType).toEqual(LyricsSourceType.none);
            expect(lyrics.plainText).toEqual('');
        });
    });
});
