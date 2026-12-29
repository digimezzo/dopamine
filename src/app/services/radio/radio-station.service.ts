import { Injectable } from '@angular/core';
import { DateTime } from '../../common/date-time';
import { RadioStation } from '../../data/entities/radio-station';
import { RadioStationRepositoryBase } from '../../data/repositories/radio-station-repository.base';

/**
 * Manages the stations which the user saved.
 */
@Injectable({ providedIn: 'root' })
export class RadioStationService {
    public constructor(
        private repository: RadioStationRepositoryBase,
        private dateTime: DateTime,
    ) {}

    public getStations(): RadioStation[] {
        return this.repository.getSavedRadioStations();
    }

    public addStation(name: string, url: string): void {
        // A station which was only played before already has a row
        const existingStation: RadioStation | undefined = this.repository.getRadioStationBySourceUrl(url);
        const station: RadioStation = existingStation ?? new RadioStation(name, url);

        station.name = name;
        station.isSaved = 1;
        if (station.dateAdded === 0) {
            station.dateAdded = this.dateTime.convertDateToTicks(new Date());
        }

        if (existingStation == undefined) {
            this.repository.addRadioStation(station);
        } else {
            this.repository.updateRadioStation(station);
        }
    }

    // Saves a station which was found in Radio Browser, with its details
    public saveStation(station: RadioStation, isFavorite: boolean): void {
        const existing: RadioStation | undefined = this.repository.getRadioStationBySourceUrl(station.sourceUrl);
        const saved: RadioStation = {
            ...station,
            radioStationId: existing?.radioStationId as number,
            isSaved: 1,
            isFavorite: isFavorite || existing?.isFavorite === 1 ? 1 : 0,
            dateAdded: (existing?.dateAdded ?? 0) > 0 ? existing!.dateAdded : this.dateTime.convertDateToTicks(new Date()),
            dateLastPlayed: existing?.dateLastPlayed ?? 0,
        };

        if (existing == undefined) {
            this.repository.addRadioStation(saved);
        } else {
            this.repository.updateRadioStation(saved);
        }
    }

    /**
     * Returns false when another saved station already has this URL.
     */
    public updateStation(station: RadioStation, name: string, url: string): boolean {
        const other: RadioStation | undefined = this.repository.getRadioStationBySourceUrl(url);

        if (other != undefined && other.radioStationId !== station.radioStationId) {
            if (other.isSaved === 1) {
                return false;
            }

            this.repository.deleteRadioStation(other.radioStationId);
        }

        // With another URL it is no longer the station which Radio Browser knows
        const radioBrowserUuid: string = url === station.sourceUrl ? station.radioBrowserUuid : '';
        this.repository.updateRadioStation({ ...station, name, sourceUrl: url, radioBrowserUuid });

        return true;
    }

    public removeStation(station: RadioStation): void {
        this.repository.deleteRadioStation(station.radioStationId);
    }

    public toggleFavorite(station: RadioStation): void {
        this.repository.updateRadioStation({ ...station, isFavorite: station.isFavorite === 1 ? 0 : 1 });
    }
}
