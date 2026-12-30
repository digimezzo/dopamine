import { Component, EventEmitter, Input, OnDestroy, OnInit, Output } from '@angular/core';
import { Subscription } from 'rxjs';
import { Logger } from '../../../../../../common/logger';
import { RadioStation } from '../../../../../../data/entities/radio-station';
import { RadioBrowsePage, RadioBrowseService, RadioCountry } from '../../../../../../services/radio/radio-browse.service';
import { RadioFilterOption } from '../radio-filter/radio-filter.component';
import { RadioViewState } from '../radio-view-state';
import { RadioPlayerStatus } from '../../../../../../services/playback/audio-player/radio-player';
import { SearchServiceBase } from '../../../../../../services/search/search.service.base';

export interface RadioStationClick {
    station: RadioStation;
    event: MouseEvent;
}

@Component({
    selector: 'app-radio-browse-list',
    host: { style: 'display: flex; flex-direction: column; min-height: 0; flex: 1;' },
    templateUrl: './radio-browse-list.component.html',
    styleUrls: ['./radio-browse-list.component.scss'],
    standalone: false,
})
export class RadioBrowseListComponent implements OnInit, OnDestroy {
    private readonly subscription: Subscription = new Subscription();
    private requestId: number = 0;
    private nextPage: number = 0;
    private searchText: string = '';

    public constructor(
        private radioBrowseService: RadioBrowseService,
        private searchService: SearchServiceBase,
        private logger: Logger,
        private state: RadioViewState,
    ) {}

    @Input() public selectedUrl: string | undefined;
    @Input() public activeUrl: string | undefined;
    @Input() public activeStatus: RadioPlayerStatus = 'stopped';
    @Input() public playingStation: RadioStation | undefined;
    @Output() public stationSelected: EventEmitter<RadioStationClick> = new EventEmitter<RadioStationClick>();
    @Output() public stationPlayed: EventEmitter<RadioStation> = new EventEmitter<RadioStation>();

    public readonly qualityOptions: RadioFilterOption[] = [64, 128, 192, 256].map((x) => ({
        value: String(x),
        name: `${String(x)}+ kbps`,
    }));
    public countryOptions: RadioFilterOption[] = [];
    public genreOptions: RadioFilterOption[] = [];
    public stations: RadioStation[] = [];
    public isBusy: boolean = false;
    public hasFailed: boolean = false;
    public hasMore: boolean = false;

    public get genre(): string {
        return this.state.genre;
    }

    public set genre(v: string) {
        this.state.genre = v;
    }

    public get countryCode(): string {
        return this.state.countryCode;
    }

    public set countryCode(v: string) {
        this.state.countryCode = v;
    }

    public get minimumBitrate(): number {
        return this.state.minimumBitrate;
    }

    public set minimumBitrate(v: number) {
        this.state.minimumBitrate = v;
    }

    // The playing station stays in sight when the results don't contain it
    public get pinnedStation(): RadioStation | undefined {
        const isInResults: boolean = this.stations.some((x) => x.sourceUrl === this.activeUrl);

        return isInResults || this.playingStation?.sourceUrl !== this.activeUrl ? undefined : this.playingStation;
    }

    public get isOffline(): boolean {
        return !navigator.onLine;
    }

    public async ngOnInit(): Promise<void> {
        this.searchText = this.searchService.delayedSearchText ?? '';
        this.subscription.add(
            this.searchService.delayedSearchTextChanged$.subscribe((searchText) => {
                this.searchText = searchText;
                void this.searchAsync();
            }),
        );

        await Promise.all([this.searchAsync(), this.loadFiltersAsync()]);
    }

    public ngOnDestroy(): void {
        this.subscription.unsubscribe();
    }

    // Starts again from the first page
    public async searchAsync(): Promise<void> {
        this.nextPage = 0;
        this.stations = [];
        this.hasMore = false;
        await this.loadMoreAsync();
    }

    public async loadMoreAsync(): Promise<void> {
        const requestId: number = ++this.requestId;
        this.isBusy = true;
        this.hasFailed = false;

        try {
            const page: RadioBrowsePage = await this.radioBrowseService.searchAsync(
                { name: this.searchText.trim(), tag: this.genre, countryCode: this.countryCode, minimumBitrate: this.minimumBitrate },
                this.nextPage,
            );

            // The filters may have changed in the meantime
            if (requestId !== this.requestId) {
                return;
            }

            // Popularity changes, so a station can show up on two pages
            const urls: Set<string> = new Set(this.stations.map((x) => x.sourceUrl));
            this.stations = [...this.stations, ...page.stations.filter((x) => !urls.has(x.sourceUrl) && urls.add(x.sourceUrl))];
            this.hasMore = page.hasMore;
            this.nextPage++;
        } catch (e: unknown) {
            if (requestId !== this.requestId) {
                return;
            }

            this.logger.error(e, 'Could not search for stations', 'RadioBrowseListComponent', 'loadMoreAsync');
            this.hasFailed = true;
        }

        this.isBusy = false;
    }

    private async loadFiltersAsync(): Promise<void> {
        try {
            const [countries, genres]: [RadioCountry[], string[]] = await Promise.all([
                this.radioBrowseService.getCountriesAsync(),
                this.radioBrowseService.getGenresAsync(),
            ]);
            this.countryOptions = countries.map((x) => ({ value: x.code, name: x.name }));
            this.genreOptions = genres.map((x) => ({ value: x, name: x }));
        } catch (e: unknown) {
            this.logger.error(e, 'Could not get the filters', 'RadioBrowseListComponent', 'loadFiltersAsync');
        }
    }
}
