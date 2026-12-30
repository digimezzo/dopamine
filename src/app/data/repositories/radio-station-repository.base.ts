import { RadioStation } from '../entities/radio-station';

export abstract class RadioStationRepositoryBase {
    public abstract addRadioStation(station: RadioStation): number;
    public abstract getRadioStationBySourceUrl(sourceUrl: string): RadioStation | undefined;
    public abstract getSavedRadioStations(): RadioStation[];
    public abstract getRecentlyPlayedRadioStations(maximumNumber: number): RadioStation[];
    public abstract updateRadioStation(station: RadioStation): void;
    public abstract addSecondsPlayed(radioStationId: number, seconds: number): void;
    public abstract deleteRadioStation(radioStationId: number): void;
}
