import { QueryParts } from './query-parts';

const { QueryParts: WorkerQueryParts } = require('../../../main/background-work/data/query-parts');

it.each(['', '2', '3'])('should select a representative track path for album key index %p', (albumKeyIndex: string) => {
    const query = QueryParts.selectAlbumDataQueryPart(albumKeyIndex, true);

    expect(query).toContain("MIN(NULLIF(t.Path, '')) AS representativeTrackPath");
});

describe.each([
    ['renderer', QueryParts],
    ['worker', WorkerQueryParts],
])('%s album artwork query', (_name, queryParts) => {
    it.each(['', '2', '3'])('should exclude blank album keys from the artwork join for index %p', (albumKeyIndex: string) => {
        const query: string = queryParts.selectAlbumDataQueryPart(albumKeyIndex, false);

        expect(query).toContain(`LEFT JOIN AlbumArtwork a ON t.AlbumKey${albumKeyIndex}=a.AlbumKey`);
        expect(query).toContain(`AND TRIM(t.AlbumKey${albumKeyIndex}) <> ''`);
    });
});

it('should sum indexed track durations per album and use zero for missing durations', () => {
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(':memory:');
    try {
        db.exec(`CREATE TABLE AlbumArtwork (AlbumKey, ArtworkID);
                 CREATE TABLE Track (AlbumKey, AlbumTitle, AlbumArtists, Path, Artists, Year, Genres,
                                     DateFileCreated, DateAdded, DateLastPlayed, PlayCount, Duration);
                 INSERT INTO Track (AlbumKey, Duration) VALUES
                     ('double', 90000), ('double', 90000), ('single', 120000), ('missing', NULL)`);

        const rows = db.prepare(QueryParts.selectAlbumDataQueryPart('', false) + ' GROUP BY t.AlbumKey ORDER BY t.AlbumKey').all();
        expect(rows).toMatchObject([
            { albumKey: 'double', totalDuration: 180000 },
            { albumKey: 'missing', totalDuration: 0 },
            { albumKey: 'single', totalDuration: 120000 },
        ]);
    } finally {
        db.close();
    }
});
