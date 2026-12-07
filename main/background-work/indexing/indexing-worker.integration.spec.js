const fs = require('fs');
const os = require('os');
const path = require('path');
const { Worker } = require('worker_threads');
const Database = require('better-sqlite3');

describe('indexing worker integration', () => {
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
                IndexingSuccess INTEGER, IndexingFailureReason TEXT, IndexingDurationMilliseconds REAL, NewRating INTEGER, Love INTEGER,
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
            expect(database.prepare('SELECT IndexingDurationMilliseconds AS duration FROM Track').get().duration).toBeGreaterThanOrEqual(0);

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
            for (const { duration } of database.prepare('SELECT IndexingDurationMilliseconds AS duration FROM Track').all()) {
                expect(duration).toEqual(expect.any(Number));
                expect(duration).toBeGreaterThanOrEqual(0);
            }

            database.prepare('UPDATE Track SET NewRating = 8, Love = 1, PlayCount = 3, IndexingDurationMilliseconds = -1').run();
            await runWorker('always');
            const durations = database.prepare('SELECT IndexingDurationMilliseconds AS duration FROM Track ORDER BY TrackID').all();
            for (const { duration } of durations) {
                expect(duration).toBeGreaterThanOrEqual(0);
            }
            await runWorker('replaygain');
            expect(database.prepare('SELECT IndexingDurationMilliseconds AS duration FROM Track ORDER BY TrackID').all()).toEqual(durations);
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
