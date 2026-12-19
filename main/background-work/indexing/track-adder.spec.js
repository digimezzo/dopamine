const { TrackRepositoryMock } = require('../mocks/track-repository-mock');
const { FolderTrackRepositoryMock } = require('../mocks/folder-track-repository-mock');
const { IndexablePathFetcherMock } = require('../mocks/indexable-path-fetcher-mock');
const { LoggerMock } = require('../mocks/logger-mock');
const { WorkerProxyMock } = require('../mocks/worker-proxy-mock');
const { Track } = require('../data/entities/track');
const { IndexablePath } = require('./indexable-path');
const { RemovedTrackRepositoryMock } = require('../mocks/removed-track-repository-mock');
const { TrackFillerMock } = require('../mocks/track-filler-mock');
const { TrackAdder } = require('./track-adder');
const { RemovedTrack } = require('../data/entities/removed-track');
const { FolderTrack } = require('../data/entities/folder-track');

describe('TrackAdder', () => {
    const platformDescriptor = Object.getOwnPropertyDescriptor(process, 'platform');
    let removedTrackRepositoryMock;
    let folderTrackRepositoryMock;
    let trackRepositoryMock;
    let indexablePathFetcherMock;
    let trackFillerMock;
    let workerProxyMock;
    let loggerMock;
    let writerMock;

    beforeEach(() => {
        removedTrackRepositoryMock = new RemovedTrackRepositoryMock();
        folderTrackRepositoryMock = new FolderTrackRepositoryMock();
        trackRepositoryMock = new TrackRepositoryMock();
        indexablePathFetcherMock = new IndexablePathFetcherMock();
        trackFillerMock = new TrackFillerMock();
        workerProxyMock = new WorkerProxyMock();
        loggerMock = new LoggerMock();
        writerMock = {
            writeBatch: jest.fn((entries) =>
                entries.map((entry) => {
                    try {
                        trackRepositoryMock.addTrack(entry.track);
                        const track = trackRepositoryMock.getTrackByPath(entry.track.path);
                        folderTrackRepositoryMock.addFolderTrack(new FolderTrack(entry.folderId, track.trackId));
                        return { entry };
                    } catch (error) {
                        return { entry, error };
                    }
                }),
            ),
            close: jest.fn(),
        };
    });

    afterEach(() => {
        Object.defineProperty(process, 'platform', platformDescriptor);
    });

    function createSut() {
        return new TrackAdder(
            removedTrackRepositoryMock,
            trackRepositoryMock,
            indexablePathFetcherMock,
            trackFillerMock,
            workerProxyMock,
            loggerMock,
            { open: () => writerMock },
        );
    }

    describe('addTracksThatAreNotInTheDatabase', () => {
        it('commits completed tracks in bounded batches and flushes the remainder', async () => {
            const paths = Array.from({ length: 205 }, (_, i) => new IndexablePath(`/music/${i}.mp3`, 1, 1));
            indexablePathFetcherMock.getIndexablePathsForAllFoldersAsyncReturnValue = paths;
            trackRepositoryMock.getTrackByPathReturnValues = Object.fromEntries(paths.map((entry, i) => [entry.path, { trackId: i + 1 }]));
            const filledAtCommit = [];
            const writeBatch = writerMock.writeBatch.getMockImplementation();
            writerMock.writeBatch.mockImplementation((entries) => {
                filledAtCommit.push(trackFillerMock.addFileMetadataToTrackCalls.length);
                return writeBatch(entries);
            });

            await createSut().addTracksThatAreNotInTheDatabaseAsync();

            expect(writerMock.writeBatch.mock.calls.map(([entries]) => entries.length)).toEqual([100, 100, 5]);
            expect(filledAtCommit).toEqual([100, 200, 205]);
            expect(folderTrackRepositoryMock.addFolderTrackCalls).toHaveLength(205);
            expect(writerMock.close).toHaveBeenCalledTimes(1);
            expect(workerProxyMock.postMessageCalls).toContainEqual(
                expect.objectContaining({ type: 'addingTracks', numberOfAddedTracks: 205, percentageOfAddedTracks: 100 }),
            );
        });

        it('logs a metadata failure and continues with subsequent tracks', async () => {
            const paths = [new IndexablePath('/music/bad.mp3', 1, 1), new IndexablePath('/music/good.mp3', 1, 1)];
            indexablePathFetcherMock.getIndexablePathsForAllFoldersAsyncReturnValue = paths;
            trackRepositoryMock.getTrackByPathReturnValues = { '/music/good.mp3': { trackId: 1 } };
            const error = new Error('metadata failed');
            trackFillerMock.addFileMetadataToTrack = jest.fn((track) => {
                if (track.path === paths[0].path) throw error;
            });
            loggerMock.error = jest.fn();

            await createSut().addTracksThatAreNotInTheDatabaseAsync();

            expect(loggerMock.error).toHaveBeenCalledWith(error, expect.stringContaining(paths[0].path), 'TrackAdder', expect.any(String));
            expect(writerMock.writeBatch.mock.calls[0][0].map((entry) => entry.track.path)).toEqual([paths[1].path]);
        });

        it('logs a batch failure and closes the writer without reporting uncommitted tracks', async () => {
            const path = new IndexablePath('/music/track.mp3', 1, 1);
            indexablePathFetcherMock.getIndexablePathsForAllFoldersAsyncReturnValue = [path];
            const error = new Error('transaction failed');
            writerMock.writeBatch.mockImplementation(() => {
                throw error;
            });
            loggerMock.error = jest.fn();

            await createSut().addTracksThatAreNotInTheDatabaseAsync();

            expect(writerMock.close).toHaveBeenCalledTimes(1);
            expect(loggerMock.error).toHaveBeenCalledWith(error, expect.any(String), 'TrackAdder', expect.any(String));
            expect(workerProxyMock.postMessageCalls).toHaveLength(0);
        });

        it('should add tracks that are not in the database', async () => {
            // Arrange
            const track1 = new Track('/home/user/Music/Track 1.mp3');
            track1.trackId = 1;

            const track2 = new Track('/home/user/Music/Track 2.mp3');
            track2.trackId = 2;

            trackRepositoryMock.getAllTracksReturnValue = [track1, track2];
            removedTrackRepositoryMock.getRemovedTracksReturnValue = [];

            const indexablePath1 = new IndexablePath('/home/user/Music/Track 1.mp3', 123, 1);
            const indexablePath2 = new IndexablePath('/home/user/Music/Track 2.mp3', 456, 1);
            const indexablePath3 = new IndexablePath('/home/user/Music/Track 3.mp3', 789, 1);

            indexablePathFetcherMock.getIndexablePathsForAllFoldersAsyncReturnValue = [indexablePath1, indexablePath2, indexablePath3];

            const sut = createSut();

            // Act
            await sut.addTracksThatAreNotInTheDatabaseAsync();

            // Assert
            expect(trackRepositoryMock.addTrackCalls.filter((x) => x.path === '/home/user/Music/Track 3.mp3').length).toBe(1);
        });

        it('should not add tracks that are already in the database', async () => {
            // Arrange
            const track1 = new Track('/home/user/Music/Track 1.mp3');
            track1.trackId = 1;

            const track2 = new Track('/home/user/Music/Track 2.mp3');
            track2.trackId = 2;

            trackRepositoryMock.getAllTracksReturnValue = [track1];
            removedTrackRepositoryMock.getRemovedTracksReturnValue = [];

            const indexablePath1 = new IndexablePath('/home/user/Music/Track 1.mp3', 123, 1);
            const indexablePath2 = new IndexablePath('/home/user/Music/Track 2.mp3', 456, 1);
            const indexablePath3 = new IndexablePath('/home/user/Music/Track 3.mp3', 789, 1);

            indexablePathFetcherMock.getIndexablePathsForAllFoldersAsyncReturnValue = [indexablePath1, indexablePath2, indexablePath3];

            const sut = createSut();

            // Act
            await sut.addTracksThatAreNotInTheDatabaseAsync();

            // Assert
            expect(trackRepositoryMock.addTrackCalls.filter((x) => x.path === '/home/user/Music/Track 1.mp3').length).toBe(0);
        });

        it.each([
            ['win32', false],
            ['linux', true],
            ['darwin', true],
        ])('compares existing track paths with platform-specific casing on %s', async (platform, shouldAdd) => {
            Object.defineProperty(process, 'platform', { value: platform });
            const storedPath = 'C:\\Music\\Album\\01 - Messages From Nowhere.m4a';
            const discoveredPath = 'c:\\music\\album\\01 - Messages from nowhere.m4a';
            trackRepositoryMock.getAllTracksReturnValue = [new Track(storedPath)];
            trackRepositoryMock.getTrackByPathReturnValues = { [discoveredPath]: { trackId: 2 } };
            indexablePathFetcherMock.getIndexablePathsForAllFoldersAsyncReturnValue = [new IndexablePath(discoveredPath, 1, 1)];

            await createSut().addTracksThatAreNotInTheDatabaseAsync();

            expect(trackRepositoryMock.addTrackCalls.map((track) => track.path)).toEqual(shouldAdd ? [discoveredPath] : []);
            expect(trackRepositoryMock.getAllTracksReturnValue[0].path).toBe(storedPath);
        });

        it.each([
            ['win32', true, false],
            ['win32', false, true],
            ['linux', true, true],
        ])('compares removed paths on %s when skip removed is %s', async (platform, skipRemoved, shouldAdd) => {
            Object.defineProperty(process, 'platform', { value: platform });
            const discoveredPath = 'c:\\music\\album\\song.m4a';
            removedTrackRepositoryMock.getRemovedTracksReturnValue = [new RemovedTrack('C:\\Music\\Album\\Song.m4a')];
            workerProxyMock.skipRemovedFilesDuringRefreshReturnValue = skipRemoved;
            trackRepositoryMock.getTrackByPathReturnValues = { [discoveredPath]: { trackId: 1 } };
            indexablePathFetcherMock.getIndexablePathsForAllFoldersAsyncReturnValue = [new IndexablePath(discoveredPath, 1, 1)];

            await createSut().addTracksThatAreNotInTheDatabaseAsync();

            expect(trackRepositoryMock.addTrackCalls.map((track) => track.path)).toEqual(shouldAdd ? [discoveredPath] : []);
        });

        it('should add a folderTrack when adding a track to the database', async () => {
            // Arrange
            const track1 = new Track('/home/user/Music/Track 1.mp3');
            track1.trackId = 1;

            trackRepositoryMock.getAllTracksReturnValue = [];
            trackRepositoryMock.getTrackByPathReturnValues = { '/home/user/Music/Track 1.mp3': track1 };
            removedTrackRepositoryMock.getRemovedTracksReturnValue = [];

            const indexablePath1 = new IndexablePath('/home/user/Music/Track 1.mp3', 123, 1);

            indexablePathFetcherMock.getIndexablePathsForAllFoldersAsyncReturnValue = [indexablePath1];

            const sut = createSut();

            // Act
            await sut.addTracksThatAreNotInTheDatabaseAsync();

            // Assert
            expect(folderTrackRepositoryMock.addFolderTrackCalls.filter((x) => x === '1;1').length).toBe(1);
        });

        it('should add a file metadata when adding a track to the database', async () => {
            // Arrange
            const track1 = new Track('/home/user/Music/Track 1.mp3');
            track1.trackId = 1;

            trackRepositoryMock.getAllTracksReturnValue = [];
            trackRepositoryMock.getTrackByPathReturnValues = { '/home/user/Music/Track 1.mp3': track1 };
            removedTrackRepositoryMock.getRemovedTracksReturnValue = [];

            const indexablePath1 = new IndexablePath('/home/user/Music/Track 1.mp3', 123, 1);

            indexablePathFetcherMock.getIndexablePathsForAllFoldersAsyncReturnValue = [indexablePath1];

            const sut = createSut();

            // Act
            await sut.addTracksThatAreNotInTheDatabaseAsync();

            // Assert
            expect(trackFillerMock.addFileMetadataToTrackCalls.filter((x) => x === '/home/user/Music/Track 1.mp3;false').length).toBe(1);
        });

        it('should add tracks that were previously removed, when removed tracks should not be ignored.', async () => {
            // Arrange
            workerProxyMock.skipRemovedFilesDuringRefreshReturnValue = false;

            const track1 = new Track('/home/user/Music/Track 1.mp3');
            track1.trackId = 1;

            const track2 = new Track('/home/user/Music/Track 2.mp3');
            track2.trackId = 2;

            trackRepositoryMock.getAllTracksReturnValue = [track1, track2];

            const removedTrack = new RemovedTrack('/home/user/Music/Track 3.mp3');

            removedTrackRepositoryMock.getRemovedTracksReturnValue = [removedTrack];

            const indexablePath1 = new IndexablePath('/home/user/Music/Track 1.mp3', 123, 1);
            const indexablePath2 = new IndexablePath('/home/user/Music/Track 2.mp3', 456, 1);
            const indexablePath3 = new IndexablePath('/home/user/Music/Track 3.mp3', 789, 1);

            indexablePathFetcherMock.getIndexablePathsForAllFoldersAsyncReturnValue = [indexablePath1, indexablePath2, indexablePath3];

            const sut = createSut();

            // Act
            await sut.addTracksThatAreNotInTheDatabaseAsync();

            // Assert
            expect(trackRepositoryMock.addTrackCalls.filter((x) => x.path === '/home/user/Music/Track 3.mp3').length).toBe(1);
        });

        it('should not add tracks that were previously removed, when removed tracks should be ignored.', async () => {
            // Arrange
            workerProxyMock.skipRemovedFilesDuringRefreshReturnValue = true;

            const track1 = new Track('/home/user/Music/Track 1.mp3');
            track1.trackId = 1;

            const track2 = new Track('/home/user/Music/Track 2.mp3');
            track2.trackId = 2;

            trackRepositoryMock.getAllTracksReturnValue = [track1, track2];

            const removedTrack = new RemovedTrack('/home/user/Music/Track 3.mp3');

            removedTrackRepositoryMock.getRemovedTracksReturnValue = [removedTrack];

            const indexablePath1 = new IndexablePath('/home/user/Music/Track 1.mp3', 123, 1);
            const indexablePath2 = new IndexablePath('/home/user/Music/Track 2.mp3', 456, 1);
            const indexablePath3 = new IndexablePath('/home/user/Music/Track 3.mp3', 789, 1);

            indexablePathFetcherMock.getIndexablePathsForAllFoldersAsyncReturnValue = [indexablePath1, indexablePath2, indexablePath3];

            const sut = createSut();

            // Act
            await sut.addTracksThatAreNotInTheDatabaseAsync();

            // Assert
            expect(trackRepositoryMock.addTrackCalls.filter((x) => x.path === '/home/user/Music/Track 3.mp3').length).toBe(0);
        });
    });
});
