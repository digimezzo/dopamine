import { CdkVirtualScrollViewport } from '@angular/cdk/scrolling';
import { AfterViewInit, Component, Input, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { MatMenuTrigger } from '@angular/material/menu';
import { Subscription } from 'rxjs';
import { Constants } from '../../../../../common/application/constants';
import { Logger } from '../../../../../common/logger';
import { SemanticZoomHeaderAdder } from '../../../../../common/semantic-zoom-header-adder';
import { PromiseUtils } from '../../../../../common/utils/promise-utils';
import { ArtistModel } from '../../../../../services/artist/artist-model';
import { ArtistType, artistTypeKey } from '../../../../../services/artist/artist-type';
import { AddToPlaylistMenu } from '../../../add-to-playlist-menu';
import { ArtistsPersister } from '../artists-persister';
import { ArtistOrder, artistOrderKey } from './artist-order';
import { PlaybackService } from '../../../../../services/playback/playback.service';
import { SemanticZoomServiceBase } from '../../../../../services/semantic-zoom/semantic-zoom.service.base';
import { ApplicationServiceBase } from '../../../../../services/application/application.service.base';
import { SchedulerBase } from '../../../../../common/scheduling/scheduler.base';
import { SelectionWatcher } from '../../../selection-watcher';
import { ContextMenuOpener } from '../../../context-menu-opener';
import { ArtistSorter } from '../../../../../common/sorting/artist-sorter';
import { Timer } from '../../../../../common/scheduling/timer';
import { TrackServiceBase } from '../../../../../services/track/track.service.base';
import { TrackModels } from '../../../../../services/track/track-models';
import { SettingsBase } from '../../../../../common/settings/settings.base';
import { DialogServiceBase } from '../../../../../services/dialog/dialog.service.base';
import { ScrollPositionService } from '../../../../../services/scroll-position/scroll-position.service';
import { SearchServiceBase } from '../../../../../services/search/search.service.base';
import { BaseVirtualScrollBrowser } from '../../base-virtual-scroll-browser';

@Component({
    selector: 'app-artist-browser',
    host: { style: 'display: block' },
    templateUrl: './artist-browser.component.html',
    styleUrls: ['./artist-browser.component.scss'],
    providers: [SelectionWatcher],
    standalone: false,
})
export class ArtistBrowserComponent extends BaseVirtualScrollBrowser implements OnInit, AfterViewInit, OnDestroy {
    @ViewChild(CdkVirtualScrollViewport) public viewPort: CdkVirtualScrollViewport;

    public readonly artistTypes: ArtistType[] = Object.values(ArtistType).filter((x): x is ArtistType => typeof x === 'number');
    public readonly artistTypeKey = artistTypeKey;
    public readonly artistTypeIconClass = (): string => 'las la-users';

    public readonly artistOrders: ArtistOrder[] = Object.values(ArtistOrder).filter((x): x is ArtistOrder => typeof x === 'number');
    public readonly artistOrderKey = artistOrderKey;
    public readonly artistOrderIconClass = (order: ArtistOrder): string =>
        order === ArtistOrder.byArtistAscending ? 'las la-sort-alpha-down' : 'las la-sort-alpha-up';

    private _artists: ArtistModel[] = [];
    private _artistsPersister: ArtistsPersister;
    private subscription: Subscription = new Subscription();

    public constructor(
        public trackService: TrackServiceBase,
        public playbackService: PlaybackService,
        private semanticZoomService: SemanticZoomServiceBase,
        private applicationService: ApplicationServiceBase,
        public addToPlaylistMenu: AddToPlaylistMenu,
        public selectionWatcher: SelectionWatcher<ArtistModel>,
        public contextMenuOpener: ContextMenuOpener,
        private artistSorter: ArtistSorter,
        private semanticZoomHeaderAdder: SemanticZoomHeaderAdder,
        private scheduler: SchedulerBase,
        private dialogService: DialogServiceBase,
        public settings: SettingsBase,
        private logger: Logger,
        scrollPositionService: ScrollPositionService,
        searchService: SearchServiceBase,
    ) {
        super(scrollPositionService, searchService);

        this.selectionWatcher.onSelectAll = (): void => {
            this.artistsPersister.setSelectedArtists(this.selectionWatcher.selectedItems);
        };
    }

    public shouldZoomOut: boolean = false;

    @ViewChild('artistContextMenuAnchor', { read: MatMenuTrigger, static: false })
    public artistContextMenu: MatMenuTrigger;

    public orderedArtists: ArtistModel[] = [];

    public selectedArtistOrder: ArtistOrder;

    public selectedArtistType: ArtistType;

    @Input()
    public scrollPositionKey: string = 'artists';

    public get artistsPersister(): ArtistsPersister {
        return this._artistsPersister;
    }

    @Input()
    public set artistsPersister(v: ArtistsPersister) {
        this._artistsPersister = v;
        this.selectedArtistType = this.artistsPersister.getSelectedArtistType();
        this.selectedArtistOrder = this.artistsPersister.getSelectedArtistOrder();
        this.orderArtists();
    }

    public get artists(): ArtistModel[] {
        return this._artists;
    }

    @Input()
    public set artists(v: ArtistModel[]) {
        this._artists = v;
        this.selectionWatcher.initialize(this.artists, false);

        // When the component is first rendered, it happens that artistsPersister is undefined.
        if (this.artistsPersister != undefined) {
            this.orderArtists();
        }
    }

    public ngOnDestroy(): void {
        this.disposeScrollPosition(this.scrollPositionKey);

        this.subscription.unsubscribe();
    }

    public ngAfterViewInit(): void {
        this.initializeScrollPosition(this.viewPort, this.scrollPositionKey);
        this.restoreScrollPosition(this.viewPort, this.scrollPositionKey, this.orderedArtists.length > 0);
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

    public get hasSelectedArtists(): boolean {
        if (this.artistsPersister == undefined) {
            return false;
        }

        return this.artistsPersister.getSelectedArtists(this.artists).length > 0;
    }

    public setSelectedArtists(event: MouseEvent, artistToSelect: ArtistModel): void {
        if (!artistToSelect.isZoomHeader) {
            this.selectionWatcher.setSelectedItems(event, artistToSelect);
            this.artistsPersister.setSelectedArtists(this.selectionWatcher.selectedItems);
        }
    }

    public clearSelectedArtists(): void {
        this.selectionWatcher.initialize(
            this.orderedArtists.filter((x) => !x.isZoomHeader),
            false,
        );
        this.artistsPersister.setSelectedArtists([]);
    }

    public applyArtistType = (artistType: ArtistType): void => {
        this.selectedArtistType = artistType;
        this.artistsPersister.setSelectedArtistType(this.selectedArtistType);
    };

    public applyArtistOrder = (artistOrder: ArtistOrder): void => {
        this.selectedArtistOrder = artistOrder;
        this.artistsPersister.setSelectedArtistOrder(this.selectedArtistOrder);
        this.orderArtists();
    };

    public onArtistContextMenu(event: MouseEvent, artist: ArtistModel): void {
        this.contextMenuOpener.open(this.artistContextMenu, event, artist);
    }

    public async onPlayNextAsync(artist: ArtistModel): Promise<void> {
        await this.playbackService.playArtistNextAsync(artist, this.selectedArtistType);
    }

    public async onAddToQueueAsync(artist: ArtistModel): Promise<void> {
        await this.playbackService.addArtistToQueueAsync(artist, this.selectedArtistType);
    }

    public async onShuffleAndPlayAsync(artist: ArtistModel): Promise<void> {
        if (artist == undefined) {
            return;
        }

        this.playbackService.forceShuffled();
        await this.playbackService.enqueueAndPlayArtistAsync(artist, this.selectedArtistType);
    }

    public async onEditArtistAsync(artist: ArtistModel): Promise<void> {
        if (artist !== undefined) {
            await this.dialogService.showEditArtistAsync(artist);
        }
    }

    public togglePinned(artist: ArtistModel): void {
        const pinnedArtistNames: string[] = this.getPinnedArtistNames();
        const remainingArtistNames: string[] = pinnedArtistNames.filter((x) => x.toLowerCase() !== artist.name.toLowerCase());
        const isPinned: boolean = remainingArtistNames.length < pinnedArtistNames.length;

        this.settings.pinnedArtists = JSON.stringify(isPinned ? remainingArtistNames : [...pinnedArtistNames, artist.name]);
        this.orderArtists();
    }

    private orderArtists(): void {
        let orderedArtists: ArtistModel[] = [];

        const timer = new Timer();
        timer.start();

        try {
            switch (this.selectedArtistOrder) {
                case ArtistOrder.byArtistAscending:
                    orderedArtists = this.artistSorter.sortAscending(this.artists);
                    break;
                case ArtistOrder.byArtistDescending:
                    orderedArtists = this.artistSorter.sortDescending(this.artists);
                    break;
                default: {
                    orderedArtists = this.artistSorter.sortAscending(this.artists);
                    break;
                }
            }

            // Artist names are deduplicated case-insensitively, so the displayed spelling can change between refreshes.
            const pinnedArtistNames: Set<string> = new Set(this.getPinnedArtistNames().map((x) => x.toLowerCase()));

            for (const artist of orderedArtists) {
                artist.isPinned = pinnedArtistNames.has(artist.name.toLowerCase());
            }

            orderedArtists = [...orderedArtists.filter((x) => x.isPinned), ...orderedArtists.filter((x) => !x.isPinned)];

            orderedArtists = this.semanticZoomHeaderAdder.addZoomHeaders(orderedArtists) as ArtistModel[];

            timer.stop();

            this.logger.info(
                `Finished ordering artists. Time required: ${timer.elapsedMilliseconds} ms`,
                'ArtistBrowserComponent',
                'orderArtists',
            );

            this.applySelectedArtists();
        } catch (e: unknown) {
            this.logger.error(e, 'Could not order artists', 'ArtistBrowserComponent', 'orderArtists');
        }

        this.orderedArtists = [...orderedArtists];
        this.selectionWatcher.setDisplayedItems(this.orderedArtists.filter((x) => !x.isZoomHeader));
        this.restoreScrollPosition(this.viewPort, this.scrollPositionKey, this.orderedArtists.length > 0);
    }

    private getPinnedArtistNames(): string[] {
        try {
            const pinnedArtistNames: unknown = JSON.parse(this.settings.pinnedArtists);

            return Array.isArray(pinnedArtistNames) ? pinnedArtistNames.filter((x): x is string => typeof x === 'string') : [];
        } catch {
            return [];
        }
    }

    private applySelectedArtists(): void {
        const selectedArtists: ArtistModel[] = this.artistsPersister.getSelectedArtists(this.artists);

        for (const selectedArtist of selectedArtists) {
            selectedArtist.isSelected = true;
        }
    }

    private async scrollToZoomHeaderAsync(text: string): Promise<void> {
        this.shouldZoomOut = false;
        await this.scheduler.sleepAsync(Constants.semanticZoomInDelayMilliseconds);

        const normalizedText: string = text.toLowerCase();
        const selectedIndex = this.orderedArtists.findIndex((elem) => elem.zoomHeader === normalizedText && elem.isZoomHeader);

        if (selectedIndex > -1) {
            this.viewPort.scrollToIndex(selectedIndex, 'smooth');
            this.selectArtistsByZoomHeader(normalizedText);
        }
    }

    private selectArtistsByZoomHeader(zoomHeader: string): void {
        for (const artist of this.artists) {
            artist.isSelected = false;
        }

        const selectedArtists: ArtistModel[] = this.artists.filter((artist) => !artist.isZoomHeader && artist.zoomHeader === zoomHeader);

        for (const selectedArtist of selectedArtists) {
            selectedArtist.isSelected = true;
        }

        this.artistsPersister.setSelectedArtists(selectedArtists);
    }

    public async shuffleAllAsync(): Promise<void> {
        const tracks: TrackModels = this.trackService.getVisibleTracks();
        this.playbackService.forceShuffled();
        await this.playbackService.enqueueAndPlayTracksAsync(tracks.tracks);
    }

    public async enqueueAndPlayArtistAsync(artist: ArtistModel): Promise<void> {
        if (artist.isZoomHeader) {
            return;
        }

        await this.playbackService.enqueueAndPlayArtistAsync(artist, this.selectedArtistType);
    }

    public get itemSize(): number {
        return this.settings.showArtistImages ? 66 : 30;
    }
}
