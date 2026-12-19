import { MockCreator } from '../../testing/mock-creator';
import { LyricsModel } from './lyrics-model';
import { LyricsSourceType } from '../../common/api/lyrics/lyrics-source-type';
import { TrackModel } from '../track/track-model';
import { OnlineLyricsGetter } from './online-lyrics-getter';
import { IMock, It, Mock, Times } from 'typemoq';
import { Lyrics } from '../../common/api/lyrics/lyrics';
import { Logger } from '../../common/logger';
import { ChartLyricsApi } from '../../common/api/lyrics/chart-lyrics.api';
import { AZLyricsApi } from '../../common/api/lyrics/a-z-lyrics.api';
import { LrcLibApi } from '../../common/api/lyrics/lrclib.api';
import { LrcLyricsGetter } from './lrc-lyrics-getter';
import { FileAccessBase } from '../../common/io/file-access.base';

describe('OnlineLyricsGetter', () => {
    let lrcLibApiMock: IMock<LrcLibApi>;
    let chartLyricsApiMock: IMock<ChartLyricsApi>;
    let azLyricsApiMock: IMock<AZLyricsApi>;
    let fileAccessMock: IMock<FileAccessBase>;
    let lrcLyricsGetter: LrcLyricsGetter;
    let loggerMock: IMock<Logger>;

    beforeEach(() => {
        lrcLibApiMock = Mock.ofType<LrcLibApi>();
        chartLyricsApiMock = Mock.ofType<ChartLyricsApi>();
        azLyricsApiMock = Mock.ofType<AZLyricsApi>();
        fileAccessMock = Mock.ofType<FileAccessBase>();
        fileAccessMock.setup((x) => x.getPathWithoutExtension(It.isAny())).returns((p: string) => p.replace(/\.[^.]+$/, ''));
        fileAccessMock.setup((x) => x.pathExists(It.isAny())).returns(() => false);
        lrcLyricsGetter = new LrcLyricsGetter(fileAccessMock.object);
        loggerMock = Mock.ofType<Logger>();

        lrcLibApiMock
            .setup((x) => x.getLyricsAsync(It.isAny(), It.isAny(), It.isAny(), It.isAny()))
            .returns(() => Promise.resolve(Lyrics.empty()));
    });

    function createInstance(): OnlineLyricsGetter {
        return new OnlineLyricsGetter(
            lrcLibApiMock.object,
            chartLyricsApiMock.object,
            azLyricsApiMock.object,
            lrcLyricsGetter,
            fileAccessMock.object,
            loggerMock.object,
        );
    }

    describe('constructor', () => {
        it('should create', () => {
            // Arrange, Act
            const instance: OnlineLyricsGetter = createInstance();

            // Assert
            expect(instance).toBeDefined();
        });
    });

    describe('getLyricsAsync', () => {
        it('should return empty lyrics if track has no artist and title', async () => {
            // Arrange
            const track: TrackModel = MockCreator.createTrackModel('path', '', '');
            const lyrics: Lyrics = new Lyrics('ChartLyrics source', 'ChartLyrics text');
            const instance: OnlineLyricsGetter = createInstance();

            // Act
            const lyricsModel: LyricsModel = await instance.getLyricsAsync(track);

            // Assert
            chartLyricsApiMock.verify((x) => x.getLyricsAsync(It.isAny(), It.isAny()), Times.never());
            azLyricsApiMock.verify((x) => x.getLyricsAsync(It.isAny(), It.isAny()), Times.never());
            expect(lyricsModel.track).toEqual(track);
            expect(lyricsModel.sourceName).toEqual('');
            expect(lyricsModel.sourceType).toEqual(LyricsSourceType.none);
            expect(lyricsModel.plainText).toEqual('');
        });

        it('should return lyrics from AZLyrics if available', async () => {
            // Arrange
            const track: TrackModel = MockCreator.createTrackModel('path', 'title', 'artists');
            const lyrics: Lyrics = new Lyrics('AZLyrics source', 'AZLyrics text');
            azLyricsApiMock.setup((x) => x.getLyricsAsync(track.rawFirstArtist, track.rawTitle)).returns(() => Promise.resolve(lyrics));
            const instance: OnlineLyricsGetter = createInstance();

            // Act
            const lyricsModel: LyricsModel = await instance.getLyricsAsync(track);

            // Assert
            expect(lyricsModel.track).toEqual(track);
            expect(lyricsModel.sourceName).toEqual('AZLyrics source');
            expect(lyricsModel.sourceType).toEqual(LyricsSourceType.online);
            expect(lyricsModel.plainText).toEqual('AZLyrics text');
        });

        it('should return lyrics from ChartLyrics if no lyrics from AZLyrics are available', async () => {
            // Arrange
            const track: TrackModel = MockCreator.createTrackModel('path', 'title', 'artists');
            const lyrics: Lyrics = new Lyrics('ChartLyrics source', 'ChartLyrics text');
            azLyricsApiMock
                .setup((x) => x.getLyricsAsync(track.rawFirstArtist, track.rawTitle))
                .returns(() => Promise.resolve(Lyrics.empty()));
            chartLyricsApiMock.setup((x) => x.getLyricsAsync(track.rawFirstArtist, track.rawTitle)).returns(() => Promise.resolve(lyrics));
            const instance: OnlineLyricsGetter = createInstance();

            // Act
            const lyricsModel: LyricsModel = await instance.getLyricsAsync(track);

            // Assert
            expect(lyricsModel.track).toEqual(track);
            expect(lyricsModel.sourceName).toEqual('ChartLyrics source');
            expect(lyricsModel.sourceType).toEqual(LyricsSourceType.online);
            expect(lyricsModel.plainText).toEqual('ChartLyrics text');
        });

        it('should return empty lyrics if no online lyrics are availalble', async () => {
            // Arrange
            const track: TrackModel = MockCreator.createTrackModel('path', 'title', 'artists');
            chartLyricsApiMock
                .setup((x) => x.getLyricsAsync(track.rawFirstArtist, track.rawTitle))
                .returns(() => Promise.resolve(Lyrics.empty()));
            azLyricsApiMock
                .setup((x) => x.getLyricsAsync(track.rawFirstArtist, track.rawTitle))
                .returns(() => Promise.resolve(Lyrics.empty()));
            const instance: OnlineLyricsGetter = createInstance();

            // Act
            const lyricsModel: LyricsModel = await instance.getLyricsAsync(track);

            // Assert
            expect(lyricsModel.track).toEqual(track);
            expect(lyricsModel.sourceName).toEqual('');
            expect(lyricsModel.sourceType).toEqual(LyricsSourceType.none);
            expect(lyricsModel.plainText).toEqual('');
        });

        it('should return timed lyrics from LRCLIB and save sidecar .lrc file when synced lyrics are returned', async () => {
            // Arrange
            const track: TrackModel = MockCreator.createTrackModel('/music/song.mp3', 'Bohemian Rhapsody', 'Queen');
            const synced = '[00:01.00]Is this the real life?\n[00:05.50]Is this just fantasy?';
            lrcLibApiMock.reset();
            lrcLibApiMock
                .setup((x) => x.getLyricsAsync(track.rawFirstArtist, track.rawTitle, track.rawAlbumTitle, 0))
                .returns(() => Promise.resolve(new Lyrics('LRCLIB', synced, true)));
            const instance: OnlineLyricsGetter = createInstance();

            // Act
            const lyricsModel: LyricsModel = await instance.getLyricsAsync(track);

            // Assert
            expect(lyricsModel.sourceName).toEqual('LRCLIB');
            expect(lyricsModel.sourceType).toEqual(LyricsSourceType.online);
            expect(lyricsModel.plainText).toEqual('Is this the real life?\nIs this just fantasy?');
            expect(lyricsModel.textLines).toEqual(['Is this the real life?', 'Is this just fantasy?']);
            expect(lyricsModel.startTimeStamps).toEqual([1, 5.5]);
            fileAccessMock.verify((x) => x.writeToFile('/music/song.lrc', synced), Times.once());
            azLyricsApiMock.verify((x) => x.getLyricsAsync(It.isAny(), It.isAny()), Times.never());
        });

        it('should not overwrite an existing .lrc file when saving LRCLIB synced lyrics', async () => {
            // Arrange
            const track: TrackModel = MockCreator.createTrackModel('/music/song.mp3', 'Title', 'Artist');
            const synced = '[00:01.00]Line 1';
            fileAccessMock.reset();
            fileAccessMock.setup((x) => x.getPathWithoutExtension('/music/song.mp3')).returns(() => '/music/song');
            fileAccessMock.setup((x) => x.pathExists('/music/song.lrc')).returns(() => true);
            lrcLibApiMock.reset();
            lrcLibApiMock
                .setup((x) => x.getLyricsAsync(track.rawFirstArtist, track.rawTitle, track.rawAlbumTitle, 0))
                .returns(() => Promise.resolve(new Lyrics('LRCLIB', synced, true)));
            const instance: OnlineLyricsGetter = createInstance();

            // Act
            const lyricsModel: LyricsModel = await instance.getLyricsAsync(track);

            // Assert
            expect(lyricsModel.textLines).toEqual(['Line 1']);
            fileAccessMock.verify((x) => x.writeToFile(It.isAny(), It.isAny()), Times.never());
        });

        it('should still return timed lyrics if saving the .lrc file throws', async () => {
            // Arrange
            const track: TrackModel = MockCreator.createTrackModel('/readonly/song.mp3', 'Title', 'Artist');
            const synced = '[00:01.00]Line 1';
            fileAccessMock.setup((x) => x.writeToFile('/readonly/song.lrc', synced)).throws(new Error('EACCES'));
            lrcLibApiMock.reset();
            lrcLibApiMock
                .setup((x) => x.getLyricsAsync(track.rawFirstArtist, track.rawTitle, track.rawAlbumTitle, 0))
                .returns(() => Promise.resolve(new Lyrics('LRCLIB', synced, true)));
            const instance: OnlineLyricsGetter = createInstance();

            // Act
            const lyricsModel: LyricsModel = await instance.getLyricsAsync(track);

            // Assert
            expect(lyricsModel.plainText).toEqual('Line 1');
            expect(lyricsModel.startTimeStamps).toEqual([1]);
            loggerMock.verify((x) => x.error(It.isAny(), It.isAny(), 'OnlineLyricsGetter', 'trySaveLrcFile'), Times.once());
        });

        it('should return plain lyrics from LRCLIB without writing a .lrc file when lyrics are unsynced', async () => {
            // Arrange
            const track: TrackModel = MockCreator.createTrackModel('/music/song.mp3', 'Title', 'Artist');
            lrcLibApiMock.reset();
            lrcLibApiMock
                .setup((x) => x.getLyricsAsync(track.rawFirstArtist, track.rawTitle, track.rawAlbumTitle, 0))
                .returns(() => Promise.resolve(new Lyrics('LRCLIB', 'Plain verse 1', false)));
            const instance: OnlineLyricsGetter = createInstance();

            // Act
            const lyricsModel: LyricsModel = await instance.getLyricsAsync(track);

            // Assert
            expect(lyricsModel.sourceName).toEqual('LRCLIB');
            expect(lyricsModel.sourceType).toEqual(LyricsSourceType.online);
            expect(lyricsModel.plainText).toEqual('Plain verse 1');
            expect(lyricsModel.textLines).toEqual([]);
            fileAccessMock.verify((x) => x.writeToFile(It.isAny(), It.isAny()), Times.never());
        });
    });
});
