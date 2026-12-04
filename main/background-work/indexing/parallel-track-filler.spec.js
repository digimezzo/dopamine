const fs = require('fs');
const os = require('os');
const path = require('path');
const { ParallelTrackFiller } = require('./parallel-track-filler');
const { Track } = require('../data/entities/track');
const { mapInOrder } = require('./map-in-order');
const { Worker } = require('worker_threads');
const Database = require('better-sqlite3');

describe('parallel metadata indexing', () => {
    it('runs bounded work concurrently and yields results in input order', async () => {
        let active = 0;
        let maximumActive = 0;
        const results = [];

        for await (const result of mapInOrder([1, 2, 3], 2, async (value) => {
            active++;
            maximumActive = Math.max(maximumActive, active);
            await new Promise((resolve) => setTimeout(resolve, value === 1 ? 40 : 5));
            active--;
            if (value === 2) {
                throw new Error('bad track');
            }
            return value;
        })) {
            results.push(result);
        }

        expect(maximumActive).toBe(2);
        expect(results.map((result) => result.item)).toEqual([1, 2, 3]);
        expect(results[1].error.message).toBe('bad track');
        expect(results[2].value).toBe(3);
    });

    it('uses worker threads for metadata and ReplayGain and preserves per-track failures', async () => {
        const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dopamine-indexing-'));
        const logs = path.join(directory, 'logs');
        const file = path.join(directory, 'track.wav');
        fs.mkdirSync(logs);
        const wav = Buffer.alloc(44 + 1600);
        wav.write('RIFF', 0);
        wav.writeUInt32LE(wav.length - 8, 4);
        wav.write('WAVEfmt ', 8);
        wav.writeUInt32LE(16, 16);
        wav.writeUInt16LE(1, 20);
        wav.writeUInt16LE(1, 22);
        wav.writeUInt32LE(8000, 24);
        wav.writeUInt32LE(16000, 28);
        wav.writeUInt16LE(2, 32);
        wav.writeUInt16LE(16, 34);
        wav.write('data', 36);
        wav.writeUInt32LE(1600, 40);
        fs.writeFileSync(file, wav);
        const pool = new ParallelTrackFiller(directory);

        try {
            const track = new Track(file);
            track.rating = 8;
            track.love = 1;
            const work = [
                pool.addFileMetadataToTrack(track, false),
                pool.addFileMetadataToTrack(new Track(path.join(directory, 'missing.wav')), false),
                pool.addFileMetadataToTrack(new Track(file), false),
                pool.addFileMetadataToTrack(new Track(file), false),
            ];
            expect(pool.workers).toHaveLength(4);
            const [filled, failed, third, fourth] = await Promise.all(work);

            expect(filled).toBe(track);
            expect(filled).toEqual(
                expect.objectContaining({
                    path: file,
                    fileName: 'track.wav',
                    sampleRate: 8000,
                    fileSize: wav.length,
                    rating: 8,
                    love: 1,
                    indexingSuccess: 1,
                    needsAlbumArtworkIndexing: 1,
                }),
            );
            expect(failed.indexingSuccess).toBe(0);
            expect(failed.indexingFailureReason).not.toBe('');
            expect(third.indexingSuccess).toBe(1);
            expect(fourth.indexingSuccess).toBe(1);
            expect((await pool.addReplayGainMetadataToTrack(track)).indexingSuccess).toBe(1);
            const timing = pool.getTimingSummary();
            expect(timing.completed).toBe(5);
            expect(timing.workerCounts.reduce((sum, count) => sum + count, 0)).toBe(5);
            expect(timing.peakConcurrent).toBeGreaterThanOrEqual(1);
            expect(timing.peakConcurrent).toBeLessThanOrEqual(4);
            expect(timing.spanMilliseconds).toBeGreaterThanOrEqual(0);
        } finally {
            await pool.close();
            fs.unlinkSync(file);
            for (const name of fs.readdirSync(logs)) {
                fs.unlinkSync(path.join(logs, name));
            }
            fs.rmdirSync(logs);
            fs.rmdirSync(directory);
        }
    });

    it('calculates actual worker overlap from execution intervals', () => {
        const pool = new ParallelTrackFiller(os.tmpdir(), 2);
        pool.intervals = [
            { started: 0, finished: 10 },
            { started: 2, finished: 6 },
            { started: 10, finished: 12 },
        ];
        pool.workers = [{ completed: 2 }, { completed: 1 }];

        expect(pool.getTimingSummary()).toEqual({
            completed: 3,
            workerCounts: [2, 1],
            totalMilliseconds: 16,
            spanMilliseconds: 12,
            peakConcurrent: 2,
        });
    });

    it('rejects pending and subsequent work when a worker exits unexpectedly', async () => {
        const pool = new ParallelTrackFiller(os.tmpdir(), 1);
        try {
            const pending = pool.addFileMetadataToTrack(new Track('unused.wav'), false);
            const terminated = pool.workers[0].worker.terminate();
            await expect(pending).rejects.toThrow('Metadata worker exited unexpectedly');
            await terminated;
            await expect(pool.addFileMetadataToTrack(new Track('another.wav'), false)).rejects.toThrow(
                'Metadata worker exited unexpectedly',
            );
        } finally {
            await pool.close();
        }
    });

    it('indexes and refreshes tracks through the real indexing worker', async () => {
        const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dopamine-worker-'));
        const logs = path.join(directory, 'logs');
        const music = path.join(directory, 'music');
        const file = path.join(music, 'track.wav');
        const secondFile = path.join(music, 'track2.wav');
        const databaseFile = path.join(directory, 'Dopamine.db');
        fs.mkdirSync(logs);
        fs.mkdirSync(music);
        const wav = Buffer.alloc(44 + 1600);
        wav.write('RIFF', 0);
        wav.writeUInt32LE(wav.length - 8, 4);
        wav.write('WAVEfmt ', 8);
        wav.writeUInt32LE(16, 16);
        wav.writeUInt16LE(1, 20);
        wav.writeUInt16LE(1, 22);
        wav.writeUInt32LE(8000, 24);
        wav.writeUInt32LE(16000, 28);
        wav.writeUInt16LE(2, 32);
        wav.writeUInt16LE(16, 34);
        wav.write('data', 36);
        wav.writeUInt32LE(1600, 40);
        fs.writeFileSync(file, wav);
        fs.writeFileSync(secondFile, wav);

        const database = new Database(databaseFile);
        database.exec(`
            CREATE TABLE Folder (FolderID INTEGER PRIMARY KEY, Path TEXT, ShowInCollection INTEGER);
            CREATE TABLE FolderTrack (FolderID INTEGER, TrackID INTEGER);
            CREATE TABLE RemovedTrack (TrackID INTEGER, Path TEXT, DateRemoved INTEGER);
            CREATE TABLE Track (
                TrackID INTEGER PRIMARY KEY, Artists TEXT, Genres TEXT, AlbumTitle TEXT, AlbumArtists TEXT,
                AlbumKey TEXT, AlbumKey2 TEXT, AlbumKey3 TEXT, Path TEXT, SafePath TEXT, FileName TEXT,
                MimeType TEXT, FileSize INTEGER, BitRate INTEGER, SampleRate INTEGER, TrackTitle TEXT,
                TrackNumber INTEGER, TrackCount INTEGER, DiscNumber INTEGER, DiscCount INTEGER, Duration INTEGER,
                Year INTEGER, HasLyrics INTEGER, DateAdded INTEGER, DateFileCreated INTEGER, DateLastSynced INTEGER,
                DateFileModified INTEGER, NeedsIndexing INTEGER, NeedsAlbumArtworkIndexing INTEGER,
                IndexingSuccess INTEGER, IndexingFailureReason TEXT, NewRating INTEGER, Love INTEGER,
                PlayCount INTEGER, SkipCount INTEGER, DateLastPlayed INTEGER, Composers TEXT, Conductor TEXT,
                BeatsPerMinute INTEGER, ReplayGainTrackGain REAL, ReplayGainTrackPeak REAL,
                ReplayGainAlbumGain REAL, ReplayGainAlbumPeak REAL
            );
        `);
        database.prepare('INSERT INTO Folder VALUES (1, ?, 1)').run(music);

        const runWorker = (task) =>
            new Promise((resolve, reject) => {
                const worker = new Worker(path.join(__dirname, '../workers/indexing-worker.js'), {
                    workerData: { arg: { task, applicationDataDirectory: directory, skipRemovedFilesDuringRefresh: true } },
                });
                worker.on('error', reject);
                worker.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`Worker exited with code ${code}`))));
            });

        try {
            database.exec(`
                CREATE TRIGGER reject_import BEFORE INSERT ON FolderTrack
                WHEN (SELECT Path FROM Track WHERE TrackID = NEW.TrackID) LIKE '%track2.wav'
                BEGIN SELECT RAISE(ROLLBACK, 'batch failure'); END;
            `);
            await runWorker('always');
            expect(database.prepare('SELECT COUNT(*) AS count FROM Track').get().count).toBe(0);
            expect(database.prepare('SELECT COUNT(*) AS count FROM FolderTrack').get().count).toBe(0);

            database.exec(`
                DROP TRIGGER reject_import;
                CREATE TRIGGER reject_import BEFORE INSERT ON FolderTrack
                WHEN (SELECT Path FROM Track WHERE TrackID = NEW.TrackID) LIKE '%track2.wav'
                BEGIN SELECT RAISE(ABORT, 'individual failure'); END;
            `);
            await runWorker('always');
            expect(database.prepare('SELECT Path FROM Track').all()).toEqual([{ Path: file }]);
            expect(database.prepare('SELECT FolderID, TrackID FROM FolderTrack').all()).toEqual([{ FolderID: 1, TrackID: 1 }]);

            database.exec('DROP TRIGGER reject_import;');
            await runWorker('always');
            expect(database.prepare('SELECT Path, IndexingSuccess, SampleRate FROM Track ORDER BY Path').all()).toEqual([
                { Path: file, IndexingSuccess: 1, SampleRate: 8000 },
                { Path: secondFile, IndexingSuccess: 1, SampleRate: 8000 },
            ]);
            expect(database.prepare('SELECT FolderID, TrackID FROM FolderTrack ORDER BY TrackID').all()).toEqual([
                { FolderID: 1, TrackID: 1 },
                { FolderID: 1, TrackID: 2 },
            ]);

            database.prepare('UPDATE Track SET NewRating = 8, Love = 1, PlayCount = 3').run();
            await runWorker('always');
            await runWorker('replaygain');
            expect(database.prepare('SELECT NewRating, Love, PlayCount, IndexingSuccess FROM Track ORDER BY TrackID').all()).toEqual([
                { NewRating: 8, Love: 1, PlayCount: 3, IndexingSuccess: 1 },
                { NewRating: 8, Love: 1, PlayCount: 3, IndexingSuccess: 1 },
            ]);
        } finally {
            database.close();
            fs.unlinkSync(file);
            fs.unlinkSync(secondFile);
            fs.rmdirSync(music);
            for (const name of fs.readdirSync(logs)) {
                fs.unlinkSync(path.join(logs, name));
            }
            fs.rmdirSync(logs);
            for (const name of fs.readdirSync(directory)) {
                fs.unlinkSync(path.join(directory, name));
            }
            fs.rmdirSync(directory);
        }
    });
});
