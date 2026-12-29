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

        this.repository.updateRadioStation({ ...station, name, sourceUrl: url });

        return true;
    }

    public removeStation(station: RadioStation): void {
        this.repository.deleteRadioStation(station.radioStationId);
    }

    public toggleFavorite(station: RadioStation): void {
        this.repository.updateRadioStation({ ...station, isFavorite: station.isFavorite === 1 ? 0 : 1 });
    }
}
