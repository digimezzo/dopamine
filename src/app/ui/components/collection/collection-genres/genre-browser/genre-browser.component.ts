import { CdkVirtualScrollViewport } from '@angular/cdk/scrolling';
import { AfterViewInit, Component, Input, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { MatMenuTrigger } from '@angular/material/menu';
import { Subscription } from 'rxjs';
import { Constants } from '../../../../../common/application/constants';
import { Logger } from '../../../../../common/logger';
import { SemanticZoomHeaderAdder } from '../../../../../common/semantic-zoom-header-adder';
import { PromiseUtils } from '../../../../../common/utils/promise-utils';
import { GenreModel } from '../../../../../services/genre/genre-model';
import { AddToPlaylistMenu } from '../../../add-to-playlist-menu';
import { GenresPersister } from '../genres-persister';
import { GenreOrder, genreOrderKey } from './genre-order';
import { PlaybackService } from '../../../../../services/playback/playback.service';
import { SemanticZoomServiceBase } from '../../../../../services/semantic-zoom/semantic-zoom.service.base';
import { ApplicationServiceBase } from '../../../../../services/application/application.service.base';
import { SchedulerBase } from '../../../../../common/scheduling/scheduler.base';
import { SelectionWatcher } from '../../../selection-watcher';
import { ContextMenuOpener } from '../../../context-menu-opener';
import { GenreSorter } from '../../../../../common/sorting/genre-sorter';
import { Timer } from '../../../../../common/scheduling/timer';
import { TrackModels } from '../../../../../services/track/track-models';
import { TrackServiceBase } from '../../../../../services/track/track.service.base';
import { ScrollPositionService } from '../../../../../services/scroll-position/scroll-position.service';
import { SearchServiceBase } from '../../../../../services/search/search.service.base';
import { BaseVirtualScrollBrowser } from '../../base-virtual-scroll-browser';

@Component({
    selector: 'app-genre-browser',
    host: { style: 'display: block' },
    templateUrl: './genre-browser.component.html',
    styleUrls: ['./genre-browser.component.scss'],
    providers: [SelectionWatcher],
    standalone: false,
})
export class GenreBrowserComponent extends BaseVirtualScrollBrowser implements OnInit, AfterViewInit, OnDestroy {
    @ViewChild(CdkVirtualScrollViewport) public viewPort: CdkVirtualScrollViewport;

    public readonly genreOrders: GenreOrder[] = Object.values(GenreOrder).filter((x): x is GenreOrder => typeof x === 'number');
    public readonly genreOrderKey = genreOrderKey;
    public readonly genreOrderIconClass = (order: GenreOrder): string =>
        order === GenreOrder.byGenreAscending ? 'las la-sort-alpha-down' : 'las la-sort-alpha-up';

    private _genres: GenreModel[] = [];
    private _genresPersister: GenresPersister;
    private subscription: Subscription = new Subscription();

    public constructor(
        public trackService: TrackServiceBase,
        public playbackService: PlaybackService,
        private semanticZoomService: SemanticZoomServiceBase,
        private applicationService: ApplicationServiceBase,
        public addToPlaylistMenu: AddToPlaylistMenu,
        public contextMenuOpener: ContextMenuOpener,
        public selectionWatcher: SelectionWatcher<GenreModel>,
        private genreSorter: GenreSorter,
        private semanticZoomHeaderAdder: SemanticZoomHeaderAdder,
        private scheduler: SchedulerBase,
        private logger: Logger,
        scrollPositionService: ScrollPositionService,
        searchService: SearchServiceBase,
    ) {
        super(scrollPositionService, searchService);

        this.selectionWatcher.onSelectAll = (): void => {
            this.genresPersister.setSelectedGenres(this.selectionWatcher.selectedItems);
        };
    }

    public shouldZoomOut: boolean = false;

    @ViewChild('genreContextMenuAnchor', { read: MatMenuTrigger, static: false })
    public genreContextMenu: MatMenuTrigger;

    public orderedGenres: GenreModel[] = [];

    public selectedGenreOrder: GenreOrder;

    @Input()
    public scrollPositionKey: string = 'genres';

    public get genresPersister(): GenresPersister {
        return this._genresPersister;
    }

    @Input()
    public set genresPersister(v: GenresPersister) {
        this._genresPersister = v;
        this.selectedGenreOrder = this.genresPersister.getSelectedGenreOrder();
        this.orderGenres();
    }

    public get genres(): GenreModel[] {
        return this._genres;
    }

    @Input()
    public set genres(v: GenreModel[]) {
        this._genres = v;
        this.selectionWatcher.initialize(this.genres, false);

        // When the component is first rendered, it happens that genresPersister is undefined.
        if (this.genresPersister != undefined) {
            this.orderGenres();
        }
    }

    public ngOnDestroy(): void {
        this.disposeScrollPosition(this.scrollPositionKey);

        this.subscription.unsubscribe();
    }

    public ngAfterViewInit(): void {
        this.initializeScrollPosition(this.viewPort, this.scrollPositionKey);
        this.restoreScrollPosition(this.viewPort, this.scrollPositionKey, this.orderedGenres.length > 0);
    }

    public ngOnInit(): void {
        this.subscription.add(
            this.semanticZoomService.zoomOutRequested$.subscribe(() => {
                this.shouldZoomOut = true;
            }),
        );

        this.subscription.add(
            this.semanticZoomService.zoomInRequested$.subscribe((text: string) => {
                PromiseUtils.noAwait(this.scrollToZoomHeaderAsync(text));
            }),
        );

        this.subscription.add(
            this.applicationService.mouseButtonReleased$.subscribe(() => {
                this.shouldZoomOut = false;
            }),
        );
    }

    public setSelectedGenres(event: MouseEvent, genreToSelect: GenreModel): void {
        if (!genreToSelect.isZoomHeader) {
            this.selectionWatcher.setSelectedItems(event, genreToSelect);
            this.genresPersister.setSelectedGenres(this.selectionWatcher.selectedItems);
        }
    }

    public get hasSelectedGenres(): boolean {
        if (this.genresPersister == undefined) {
            return false;
        }

        return this.genresPersister.getSelectedGenres(this.genres).length > 0;
    }

    public clearSelectedGenres(): void {
        this.selectionWatcher.initialize(
            this.orderedGenres.filter((x) => !x.isZoomHeader),
            false,
        );
        this.genresPersister.setSelectedGenres([]);
    }

    public applyGenreOrder = (genreOrder: GenreOrder): void => {
        this.selectedGenreOrder = genreOrder;
        this.genresPersister.setSelectedGenreOrder(this.selectedGenreOrder);
        this.orderGenres();
    };

    public onGenreContextMenu(event: MouseEvent, genre: GenreModel): void {
        this.contextMenuOpener.open(this.genreContextMenu, event, genre);
    }

    public async onPlayNextAsync(genre: GenreModel): Promise<void> {
        await this.playbackService.playGenreNextAsync(genre);
    }

    public async onAddToQueueAsync(genre: GenreModel): Promise<void> {
        await this.playbackService.addGenreToQueueAsync(genre);
    }

    public async onShuffleAndPlayAsync(genre: GenreModel): Promise<void> {
        if (genre == undefined) {
            return;
        }

        this.playbackService.forceShuffled();
        await this.playbackService.enqueueAndPlayGenreAsync(genre);
    }

    private orderGenres(): void {
        let orderedGenres: GenreModel[] = [];

        const timer = new Timer();
        timer.start();

        try {
            switch (this.selectedGenreOrder) {
                case GenreOrder.byGenreAscending:
                    orderedGenres = this.genreSorter.sortAscending(this.genres);
                    break;
                case GenreOrder.byGenreDescending:
                    orderedGenres = this.genreSorter.sortDescending(this.genres);
                    break;
                default: {
                    orderedGenres = this.genreSorter.sortAscending(this.genres);
                    break;
                }
            }

            orderedGenres = this.semanticZoomHeaderAdder.addZoomHeaders(orderedGenres) as GenreModel[];

            timer.stop();

            this.logger.info(
                `Finished ordering genres. Time required: ${timer.elapsedMilliseconds} ms`,
                'GenreBrowserComponent',
                'orderGenres',
            );

            this.applySelectedGenres();
        } catch (e: unknown) {
            this.logger.error(e, 'Could not order genres', 'GenreBrowserComponent', 'orderGenres');
        }

        this.orderedGenres = [...orderedGenres];
        this.selectionWatcher.setDisplayedItems(this.orderedGenres.filter((x) => !x.isZoomHeader));
        this.restoreScrollPosition(this.viewPort, this.scrollPositionKey, this.orderedGenres.length > 0);
    }

    private applySelectedGenres(): void {
        const selectedGenres: GenreModel[] = this.genresPersister.getSelectedGenres(this.genres);

        if (selectedGenres == undefined) {
            return;
        }

        for (const selectedGenre of selectedGenres) {
            selectedGenre.isSelected = true;
        }
    }

    private async scrollToZoomHeaderAsync(text: string): Promise<void> {
        this.shouldZoomOut = false;
        await this.scheduler.sleepAsync(Constants.semanticZoomInDelayMilliseconds);

        const normalizedText: string = text.toLowerCase();
        const selectedIndex = this.orderedGenres.findIndex((elem) => elem.zoomHeader === normalizedText && elem.isZoomHeader);

        if (selectedIndex > -1) {
            this.viewPort.scrollToIndex(selectedIndex, 'smooth');
            this.selectGenresByZoomHeader(normalizedText);
        }
    }

    private selectGenresByZoomHeader(zoomHeader: string): void {
        for (const genre of this.genres) {
            genre.isSelected = false;
        }

        const selectedGenres: GenreModel[] = this.genres.filter((genre) => !genre.isZoomHeader && genre.zoomHeader === zoomHeader);

        for (const selectedGenre of selectedGenres) {
            selectedGenre.isSelected = true;
        }

        this.genresPersister.setSelectedGenres(selectedGenres);
    }

    public async shuffleAllAsync(): Promise<void> {
        const tracks: TrackModels = this.trackService.getVisibleTracks();
        this.playbackService.forceShuffled();
        await this.playbackService.enqueueAndPlayTracksAsync(tracks.tracks);
    }
}
