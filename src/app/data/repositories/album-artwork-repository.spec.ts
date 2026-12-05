import Database from 'better-sqlite3';
import { DatabaseFactory } from '../database-factory';
import { AlbumArtwork } from '../entities/album-artwork';
import { AlbumArtworkRepository } from './album-artwork-repository';

describe('AlbumArtworkRepository online insertion', () => {
    let database: Database;
    let repository: AlbumArtworkRepository;

    beforeEach(() => {
        database = new Database(':memory:');
        database.exec(`
            CREATE TABLE Track (AlbumKey TEXT, AlbumKey2 TEXT, NeedsAlbumArtworkIndexing INTEGER);
            CREATE TABLE AlbumArtwork (AlbumKey TEXT, ArtworkID TEXT, IsManuallySet INTEGER);
            INSERT INTO Track VALUES ('primary', 'grouped', 1);
        `);
        repository = new AlbumArtworkRepository({ create: () => database } as DatabaseFactory);
    });

    afterEach(() => database.close());

    it('inserts only for an existing album and clears flags using the selected grouping', () => {
        expect(repository.addAlbumArtworkIfMissing(new AlbumArtwork('grouped', 'cover'), '2')).toBe(true);
        expect(database.prepare('SELECT ArtworkID FROM AlbumArtwork').get()).toEqual({ ArtworkID: 'cover' });
        expect(database.prepare('SELECT NeedsAlbumArtworkIndexing FROM Track').get()).toEqual({ NeedsAlbumArtworkIndexing: 0 });
        expect(repository.addAlbumArtworkIfMissing(new AlbumArtwork('missing', 'cover'), '2')).toBe(false);
    });

    it('does not replace existing or manually selected artwork', () => {
        database.prepare('INSERT INTO AlbumArtwork VALUES (?, ?, ?)').run('grouped', 'manual', 1);
        expect(repository.addAlbumArtworkIfMissing(new AlbumArtwork('grouped', 'online'), '2')).toBe(false);
        expect(database.prepare('SELECT ArtworkID FROM AlbumArtwork').get()).toEqual({ ArtworkID: 'manual' });
        expect(database.prepare('SELECT NeedsAlbumArtworkIndexing FROM Track').get()).toEqual({ NeedsAlbumArtworkIndexing: 1 });
    });

    it('rolls back the insertion if clearing flags fails', () => {
        database.exec(`CREATE TRIGGER fail_update BEFORE UPDATE ON Track BEGIN SELECT RAISE(ABORT, 'failed'); END;`);
        expect(() => repository.addAlbumArtworkIfMissing(new AlbumArtwork('grouped', 'online'), '2')).toThrow('failed');
        expect(database.prepare('SELECT COUNT(*) AS count FROM AlbumArtwork').get()).toEqual({ count: 0 });
    });
});
