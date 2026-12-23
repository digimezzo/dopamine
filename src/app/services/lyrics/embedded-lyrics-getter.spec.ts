import { IMock, Mock } from 'typemoq';
import { EmbeddedLyricsGetter } from './embedded-lyrics-getter';
import { LrcLyricsGetter } from './lrc-lyrics-getter';
import { FileAccessBase } from '../../common/io/file-access.base';
import { MockCreator } from '../../testing/mock-creator';
import { IFileMetadata } from '../../common/metadata/i-file-metadata';
import { LyricsModel } from './lyrics-model';
import { LyricsSourceType } from '../../common/api/lyrics/lyrics-source-type';
import { FileMetadataFactoryBase } from '../../common/metadata/file-metadata.factory.base';

describe('EmbeddedLyricsGetter', () => {
    let fileMetadataFactoryMock: IMock<FileMetadataFactoryBase>;

    beforeEach(() => {
        fileMetadataFactoryMock = Mock.ofType<FileMetadataFactoryBase>();
    });

    function createInstance(): EmbeddedLyricsGetter {
        return new EmbeddedLyricsGetter(fileMetadataFactoryMock.object, new LrcLyricsGetter(Mock.ofType<FileAccessBase>().object));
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

        it('should parse timed LRC-style embedded lyrics and sort timestamps chronologically', async () => {
            // Arrange
            const track = MockCreator.createTrackModel('path', 'title', 'artists');
            const metadataMock: IFileMetadata = {
                lyrics: '[00:10.00][00:30.00]Chorus\r\n[00:20.50]Verse',
            } as IFileMetadata;
            fileMetadataFactoryMock
                .setup((x) => x.createAsync(track.path, { duration: false, skipCovers: true }))
                .returns(() => Promise.resolve(metadataMock));
            const instance: EmbeddedLyricsGetter = createInstance();

            // Act
            const lyrics: LyricsModel = await instance.getLyricsAsync(track);

            // Assert
            expect(lyrics.sourceType).toEqual(LyricsSourceType.embedded);
            expect(lyrics.plainText).toEqual('Chorus\nVerse');
            expect(lyrics.textLines).toEqual(['Chorus', 'Verse', 'Chorus']);
            expect(lyrics.startTimeStamps).toEqual([10, 20.5, 30]);
        });

        it.each([
            ['[00:01.50]line 1\r\n[00:03.00]line 2', ['line 1', 'line 2'], [1.5, 3]],
            ['[ar:Artist]\n[00:01]line 1\n\n[00:03]line 2', ['line 1', 'line 2'], [1, 3]],
            ['[Verse]\n[00:01.00]line 1', [], []],
            ['line 1\n[00:03.00]line 2', [], []],
        ])('should only return timed lyrics if every line has a timestamp: %j', async (text, textLines, startTimeStamps) => {
            // Arrange
            const track = MockCreator.createTrackModel('path', 'title', 'artists');
            const metadataMock: IFileMetadata = { lyrics: text } as IFileMetadata;
            fileMetadataFactoryMock
                .setup((x) => x.createAsync(track.path, { duration: false, skipCovers: true }))
                .returns(() => Promise.resolve(metadataMock));
            const instance: EmbeddedLyricsGetter = createInstance();

            // Act
            const lyrics: LyricsModel = await instance.getLyricsAsync(track);

            // Assert
            expect(lyrics.sourceType).toEqual(LyricsSourceType.embedded);
            expect(lyrics.textLines).toEqual(textLines);
            expect(lyrics.startTimeStamps).toEqual(startTimeStamps);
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
