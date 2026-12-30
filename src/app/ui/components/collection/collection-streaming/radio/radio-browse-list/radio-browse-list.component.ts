import { Component, EventEmitter, Input, OnDestroy, OnInit, Output } from '@angular/core';
import { Subscription } from 'rxjs';
import { Logger } from '../../../../../../common/logger';
import { RadioStation } from '../../../../../../data/entities/radio-station';
import { RadioBrowsePage, RadioBrowseService, RadioCountry } from '../../../../../../services/radio/radio-browse.service';
import { RadioPlayerStatus } from '../../../../../../services/playback/audio-player/radio-player';
import { SearchServiceBase } from '../../../../../../services/search/search.service.base';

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
    ) {}

    @Input() public selectedUrl: string | undefined;
    @Input() public activeUrl: string | undefined;
    @Input() public activeStatus: RadioPlayerStatus = 'stopped';
    @Output() public stationSelected: EventEmitter<RadioStation> = new EventEmitter<RadioStation>();
    @Output() public stationPlayed: EventEmitter<RadioStation> = new EventEmitter<RadioStation>();

    public readonly bitrates: number[] = [64, 128, 192, 256];
    public countries: RadioCountry[] = [];
    public genres: string[] = [];
    public stations: RadioStation[] = [];
    public genre: string = '';
    public countryCode: string = '';
    public minimumBitrate: number = 0;
    public isBusy: boolean = false;
    public hasFailed: boolean = false;
    public hasMore: boolean = false;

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
            [this.countries, this.genres] = await Promise.all([
                this.radioBrowseService.getCountriesAsync(),
                this.radioBrowseService.getGenresAsync(),
            ]);
        } catch (e: unknown) {
            this.logger.error(e, 'Could not get the filters', 'RadioBrowseListComponent', 'loadFiltersAsync');
        }
    }
}
