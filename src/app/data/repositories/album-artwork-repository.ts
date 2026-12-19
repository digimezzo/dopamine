/* eslint-disable @typescript-eslint/no-unsafe-return */
/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/no-unsafe-call */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
import { Injectable } from '@angular/core';
import { DatabaseFactory } from '../database-factory';
import { AlbumArtwork } from '../entities/album-artwork';
import { AlbumArtworkRepositoryBase } from './album-artwork-repository.base';

@Injectable()
export class AlbumArtworkRepository implements AlbumArtworkRepositoryBase {
    public constructor(private databaseFactory: DatabaseFactory) {}

    public addAlbumArtwork(albumArtwork: AlbumArtwork): void {
        const database: any = this.databaseFactory.create();

        const statement = database.prepare('INSERT INTO AlbumArtwork (AlbumKey, ArtworkID, IsManuallySet) VALUES (?, ?, ?);');
        statement.run(albumArtwork.albumKey, albumArtwork.artworkId, albumArtwork.isManuallySet);
    }

    public addAlbumArtworkIfMissing(albumArtwork: AlbumArtwork, albumKeyIndex: string): boolean {
        const database: any = this.databaseFactory.create();
        const statement = database.prepare(
            `INSERT INTO AlbumArtwork (AlbumKey, ArtworkID, IsManuallySet)
             SELECT ?, ?, ?
             WHERE EXISTS (SELECT 1 FROM Track WHERE AlbumKey${albumKeyIndex} = ?)
             AND NOT EXISTS (SELECT 1 FROM AlbumArtwork WHERE AlbumKey = ?);`,
        );
        const clearFlag = database.prepare(`UPDATE Track SET NeedsAlbumArtworkIndexing = 0 WHERE AlbumKey${albumKeyIndex} = ?`);
        return database.transaction(() => {
            const inserted = statement.run(
                albumArtwork.albumKey,
                albumArtwork.artworkId,
                albumArtwork.isManuallySet,
                albumArtwork.albumKey,
                albumArtwork.albumKey,
            ).changes === 1;
            if (inserted) clearFlag.run(albumArtwork.albumKey);
            return inserted;
        })();
    }

    public getAllAlbumArtwork(): AlbumArtwork[] | undefined {
        const database: any = this.databaseFactory.create();

        const statement = database.prepare(
            `SELECT AlbumArtworkID as albumArtworkId, AlbumKey as albumKey, ArtworkID as artworkId
            FROM AlbumArtwork;`,
        );

        const albumArtwork: AlbumArtwork[] | undefined = statement.all();

        return albumArtwork;
    }

    public getNumberOfAlbumArtwork(): number {
        const database: any = this.databaseFactory.create();

        const statement = database.prepare(`SELECT COUNT(*) AS numberOfAlbumArtwork FROM AlbumArtwork;`);

        const result: any = statement.get();

        return result.numberOfAlbumArtwork;
    }

    public getNumberOfAlbumArtworkThatHasNoTrack(albumKeyIndex: string): number {
        const database: any = this.databaseFactory.create();

        const statement = database.prepare(
            `SELECT COUNT(*) AS numberOfAlbumArtwork
            FROM AlbumArtwork
            WHERE AlbumKey NOT IN (SELECT AlbumKey${albumKeyIndex} FROM Track);`,
        );

        const result: any = statement.get();

        return result.numberOfAlbumArtwork;
    }

    public deleteAlbumArtworkThatHasNoTrack(albumKeyIndex: string): number {
        const database: any = this.databaseFactory.create();

        const statement = database.prepare(`DELETE FROM AlbumArtwork WHERE AlbumKey NOT IN (SELECT AlbumKey${albumKeyIndex} FROM Track);`);

        const info = statement.run();

        return info.changes;
    }

    public clearAlbumArtworkByAlbumKey(albumKey: string): void {
        const database: any = this.databaseFactory.create();

        const statement = database.prepare(`UPDATE AlbumArtwork SET ArtworkID = '' WHERE AlbumKey = ?;`);

        statement.run(albumKey);
    }

    public deleteAlbumArtworkByAlbumKey(albumKey: string): void {
        const database: any = this.databaseFactory.create();

        const statement = database.prepare(`DELETE FROM AlbumArtwork WHERE AlbumKey = ?;`);

        statement.run(albumKey);
    }

    public deleteAlbumArtworkWithoutCover(): number {
        const database: any = this.databaseFactory.create();

        const statement = database.prepare(`DELETE FROM AlbumArtwork WHERE ArtworkID IS NULL OR ArtworkID = '';`);

        const info = statement.run();

        return info.changes;
    }

    public getNumberOfAlbumArtworkForTracksThatNeedAlbumArtworkIndexing(albumKeyIndex: string): number {
        const database: any = this.databaseFactory.create();

        const statement = database.prepare(`SELECT COUNT(*) AS numberOfAlbumArtwork FROM AlbumArtwork
        WHERE ArtworkID IS NOT NULL AND ArtworkID <> ''
        AND (IsManuallySet IS NULL OR IsManuallySet = 0)
        AND AlbumKey IN (SELECT AlbumKey${albumKeyIndex} FROM Track WHERE NeedsAlbumArtworkIndexing = 1);`);

        const result: any = statement.get();

        return result.numberOfAlbumArtwork;
    }

    public deleteAlbumArtworkForTracksThatNeedAlbumArtworkIndexing(albumKeyIndex: string): number {
        const database: any = this.databaseFactory.create();

        const statement = database.prepare(`DELETE FROM AlbumArtwork
        WHERE ArtworkID IS NOT NULL AND ArtworkID <> ''
        AND (IsManuallySet IS NULL OR IsManuallySet = 0)
        AND AlbumKey IN (SELECT AlbumKey${albumKeyIndex} FROM Track WHERE NeedsAlbumArtworkIndexing = 1);`);

        const info = statement.run();

        return info.changes;
    }

    public clearManuallySetFlag(): void {
        const database: any = this.databaseFactory.create();

        const statement = database.prepare(`UPDATE AlbumArtwork SET IsManuallySet = 0 WHERE IsManuallySet = 1;`);
        statement.run();
    }
}
