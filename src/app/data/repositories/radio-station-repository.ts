/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/no-unsafe-call */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/no-unsafe-return */
import { Injectable } from '@angular/core';
import { DatabaseFactory } from '../database-factory';
import { RadioStation } from '../entities/radio-station';
import { RadioStationRepositoryBase } from './radio-station-repository.base';

const SELECT_STATIONS = `SELECT RadioStationID as radioStationId, Name as name, SourceUrl as sourceUrl,
    RadioBrowserUuid as radioBrowserUuid, Genre as genre, Country as country, Codec as codec, Bitrate as bitrate,
    HomepageUrl as homepageUrl, ImageUrl as imageUrl, IsSaved as isSaved, IsFavorite as isFavorite,
    DateAdded as dateAdded, DateLastPlayed as dateLastPlayed,
    SecondsPlayed as secondsPlayed
    FROM RadioStation`;

@Injectable()
export class RadioStationRepository implements RadioStationRepositoryBase {
    public constructor(private databaseFactory: DatabaseFactory) {}

    public addRadioStation(station: RadioStation): number {
        const database: any = this.databaseFactory.create();

        const statement = database.prepare(
            `INSERT INTO RadioStation (Name, SourceUrl, RadioBrowserUuid, Genre, Country, Codec, Bitrate,
                HomepageUrl, ImageUrl, IsSaved, IsFavorite, DateAdded, DateLastPlayed)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        );

        return Number(statement.run(...this.getValues(station)).lastInsertRowid);
    }

    public getRadioStationBySourceUrl(sourceUrl: string): RadioStation | undefined {
        const database: any = this.databaseFactory.create();

        return database.prepare(`${SELECT_STATIONS} WHERE SourceUrl=?;`).get(sourceUrl);
    }

    public getSavedRadioStations(): RadioStation[] {
        const database: any = this.databaseFactory.create();

        return database.prepare(`${SELECT_STATIONS} WHERE IsSaved=1 ORDER BY Name COLLATE NOCASE;`).all();
    }

    public getRecentlyPlayedRadioStations(maximumNumber: number): RadioStation[] {
        const database: any = this.databaseFactory.create();

        return database.prepare(`${SELECT_STATIONS} WHERE DateLastPlayed>0 ORDER BY DateLastPlayed DESC LIMIT ?;`).all(maximumNumber);
    }

    public updateRadioStation(station: RadioStation): void {
        const database: any = this.databaseFactory.create();

        const statement = database.prepare(
            `UPDATE RadioStation SET Name=?, SourceUrl=?, RadioBrowserUuid=?, Genre=?, Country=?, Codec=?, Bitrate=?,
                HomepageUrl=?, ImageUrl=?, IsSaved=?, IsFavorite=?, DateAdded=?, DateLastPlayed=?
            WHERE RadioStationID=?;`,
        );

        statement.run(...this.getValues(station), station.radioStationId);
    }

    public addSecondsPlayed(radioStationId: number, seconds: number): void {
        const database: any = this.databaseFactory.create();

        database.prepare('UPDATE RadioStation SET SecondsPlayed=SecondsPlayed+? WHERE RadioStationID=?;').run(seconds, radioStationId);
    }

    public deleteRadioStation(radioStationId: number): void {
        const database: any = this.databaseFactory.create();

        database.prepare('DELETE FROM RadioStation WHERE RadioStationID=?;').run(radioStationId);
    }

    private getValues(station: RadioStation): (string | number)[] {
        return [
            station.name,
            station.sourceUrl,
            station.radioBrowserUuid,
            station.genre,
            station.country,
            station.codec,
            station.bitrate,
            station.homepageUrl,
            station.imageUrl,
            station.isSaved,
            station.isFavorite,
            station.dateAdded,
            station.dateLastPlayed,
        ];
    }
}
