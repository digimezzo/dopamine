import { Injectable } from '@angular/core';
import { Logger } from '../../../../../common/logger';
import { RadioStation } from '../../../../../data/entities/radio-station';
import { DialogServiceBase } from '../../../../../services/dialog/dialog.service.base';
import { RadioStationData } from '../../../../../services/dialog/radio-station-data';
import { RadioPlayerStatus } from '../../../../../services/playback/audio-player/radio-player';
import { PlaybackCoordinator } from '../../../../../services/playback/playback-coordinator';
import { RadioStationService } from '../../../../../services/radio/radio-station.service';
import { RadioTitle } from '../../../../../services/radio/radio-title';
import { SearchServiceBase } from '../../../../../services/search/search.service.base';
import { TranslatorServiceBase } from '../../../../../services/translator/translator.service.base';
import { RadioSource, RadioViewState } from './radio-view-state';

export type { RadioSource };

/**
 * State and actions which the radio panes of the Streaming page share.
 */
@Injectable()
export class RadioViewService {
    public constructor(
        private radioStationService: RadioStationService,
        private playbackCoordinator: PlaybackCoordinator,
        private dialogService: DialogServiceBase,
        private translatorService: TranslatorServiceBase,
        private searchService: SearchServiceBase,
        private logger: Logger,
        private state: RadioViewState,
    ) {}

    public readonly sources: RadioSource[] = ['favorites', 'my-stations', 'recently-played', 'browse'];
    private allStations: RadioStation[] = [];
    private recentStations: RadioStation[] = [];

    public get selectedSource(): RadioSource {
        return this.state.selectedSource ?? 'my-stations';
    }

    public set selectedSource(v: RadioSource) {
        this.state.selectedSource = v;
    }

    public get selectedStation(): RadioStation | undefined {
        return this.state.selectedStation;
    }

    public set selectedStation(v: RadioStation | undefined) {
        this.state.selectedStation = v;
    }

    public get failureMessage(): string {
        return this.playbackCoordinator.radioFailureMessage;
    }

    public initialize(): void {
        this.loadStations();

        // Only the first time, after that the last chosen source is shown
        if (this.state.selectedSource == undefined) {
            this.selectedSource = this.allStations.some((x) => x.isFavorite === 1) ? 'favorites' : 'my-stations';
        }
    }

    public get stations(): RadioStation[] {
        const searchText: string = (this.searchService.delayedSearchText ?? '').toLowerCase();

        const stations: RadioStation[] = this.selectedSource === 'recently-played' ? this.recentStations : this.allStations;

        return stations.filter(
            (x) => (this.selectedSource !== 'favorites' || x.isFavorite === 1) && x.name.toLowerCase().includes(searchText),
        );
    }

    // Titles are known only for the station which the radio played last
    public getCurrentTitle(station: RadioStation): RadioTitle | undefined {
        return this.isActive(station) ? this.playbackCoordinator.radioTitle : undefined;
    }

    public getRecentTitles(station: RadioStation): RadioTitle[] {
        const isLastPlayed: boolean = this.playbackCoordinator.currentStation?.sourceUrl === station.sourceUrl;

        return isLastPlayed ? this.playbackCoordinator.recentRadioTitles : [];
    }

    public selectSource(source: RadioSource): void {
        this.selectedSource = source;
        this.selectedStation = undefined;

        // Playing and browsing change what is stored
        this.loadStations();
    }

    // A station which was found by browsing may already be saved
    public selectStation(station: RadioStation, event?: MouseEvent): void {
        const isToggle: boolean = event?.ctrlKey === true || event?.metaKey === true;

        // As on the other screens, Ctrl+click on a selected item unselects it
        if (isToggle && this.selectedStation?.sourceUrl === station.sourceUrl) {
            this.clearSelection();
            return;
        }

        this.selectedStation = this.allStations.find((x) => x.sourceUrl === station.sourceUrl) ?? station;
    }

    public clearSelection(): void {
        this.selectedStation = undefined;
    }

    // The station which the playback controls are about, with what is saved about it
    public get playingStation(): RadioStation | undefined {
        const station: RadioStation | undefined = this.playbackCoordinator.radioStation;

        return station == undefined ? undefined : (this.allStations.find((x) => x.sourceUrl === station.sourceUrl) ?? station);
    }

    // Without a selection, the details are about what is playing
    public get detailsStation(): RadioStation | undefined {
        return this.selectedStation ?? this.playingStation;
    }

    public get activeStatus(): RadioPlayerStatus {
        return this.playbackCoordinator.radioStatus;
    }

    public get activeUrl(): string | undefined {
        const station: RadioStation | undefined = this.playbackCoordinator.currentStation;

        return station != undefined && this.isActive(station) ? station.sourceUrl : undefined;
    }

    public saveStation(station: RadioStation, isFavorite: boolean = false): void {
        this.tryChange(() => this.radioStationService.saveStation(station, isFavorite), 'saveStation');
    }

    // The status of the radio, when it is playing or trying to play this station
    public getStatus(station: RadioStation): RadioPlayerStatus {
        const isActive: boolean =
            this.playbackCoordinator.activeSource === 'radio' && this.playbackCoordinator.currentStation?.sourceUrl === station.sourceUrl;

        return isActive ? this.playbackCoordinator.radioStatus : 'stopped';
    }

    public isActive(station: RadioStation): boolean {
        const status: RadioPlayerStatus = this.getStatus(station);

        return status === 'connecting' || status === 'playing';
    }

    public async togglePlaybackAsync(station: RadioStation): Promise<void> {
        if (this.isActive(station)) {
            this.playbackCoordinator.stopStation();
        } else {
            await this.playbackCoordinator.playStationAsync(station);
            this.loadStations();
        }
    }

    public async addStationAsync(): Promise<void> {
        const title: string = await this.translatorService.getAsync('add-station');
        const data: RadioStationData | undefined = await this.dialogService.showRadioStationDialogAsync(title, '', '');

        if (data != undefined) {
            this.tryChange(() => this.radioStationService.addStation(data.name, data.url), 'addStationAsync');
        }
    }

    public async editStationAsync(station: RadioStation): Promise<void> {
        const title: string = await this.translatorService.getAsync('edit-station');
        const data: RadioStationData | undefined = await this.dialogService.showRadioStationDialogAsync(
            title,
            station.name,
            station.sourceUrl,
        );

        if (data == undefined) {
            return;
        }

        let isDuplicate: boolean = false;
        this.tryChange(() => (isDuplicate = !this.radioStationService.updateStation(station, data.name, data.url)), 'editStationAsync');

        if (isDuplicate) {
            this.dialogService.showErrorDialog(await this.translatorService.getAsync('station-exists'));
        }
    }

    public async removeStationAsync(station: RadioStation): Promise<void> {
        const title: string = await this.translatorService.getAsync('remove-station');
        const text: string = await this.translatorService.getAsync('confirm-remove-station', { stationName: station.name });

        if (await this.dialogService.showConfirmationDialogAsync(title, text)) {
            this.playbackCoordinator.closeStation(station);

            this.tryChange(() => this.radioStationService.removeStation(station), 'removeStationAsync');
        }
    }

    public toggleFavorite(station: RadioStation): void {
        if (station.isSaved !== 1) {
            this.saveStation(station, true);
            return;
        }

        this.tryChange(() => this.radioStationService.toggleFavorite(station), 'toggleFavorite');
    }

    private tryChange(change: () => void, method: string): void {
        try {
            change();
        } catch (e: unknown) {
            this.logger.error(e, 'Could not change the radio stations', 'RadioViewService', method);
        }

        this.loadStations();
    }

    // Also refreshes the selected station, which is a copy of a database row
    private loadStations(): void {
        try {
            this.allStations = this.radioStationService.getStations();
            this.recentStations = this.radioStationService.getRecentlyPlayedStations();
        } catch (e: unknown) {
            this.logger.error(e, 'Could not get the radio stations', 'RadioViewService', 'loadStations');
        }

        const selected: RadioStation | undefined = this.selectedStation;

        if (selected == undefined) {
            return;
        }

        const saved: RadioStation | undefined = this.allStations.find((x) =>
            selected.isSaved === 1 ? x.radioStationId === selected.radioStationId : x.sourceUrl === selected.sourceUrl,
        );

        // In these lists a station which is not saved stays selected
        const keepsUnsaved: boolean = this.selectedSource === 'browse' || this.selectedSource === 'recently-played';
        const unsaved: RadioStation | undefined = keepsUnsaved ? { ...selected, isSaved: 0, isFavorite: 0 } : undefined;
        this.selectedStation = saved ?? unsaved;
    }
}
