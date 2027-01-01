import { AfterViewInit, Component, ElementRef, Input, OnChanges, OnDestroy, OnInit, SimpleChanges, ViewChild } from '@angular/core';
import { CdkVirtualScrollViewport } from '@angular/cdk/scrolling';
import { MatMenuTrigger } from '@angular/material/menu';
import { debounceTime, takeUntil } from 'rxjs/operators';
import { Constants } from '../../../../common/application/constants';
import { Logger } from '../../../../common/logger';
import { NativeElementProxy } from '../../../../common/native-element-proxy';
import { AlbumModel } from '../../../../services/album/album-model';
import { AddToPlaylistMenu } from '../../add-to-playlist-menu';
import { AlbumOrder, albumOrderKey } from '../album-order';
import { BaseAlbumsPersister } from '../base-albums-persister';
import { AlbumRow } from './album-row';
import { AlbumRowsGetter } from './album-rows-getter';
import { ApplicationServiceBase } from '../../../../services/application/application.service.base';
import { SelectionWatcher } from '../../selection-watcher';
import { ContextMenuOpener } from '../../context-menu-opener';
import { Timer } from '../../../../common/scheduling/timer';
import { Subject } from 'rxjs';
import { PlaybackService } from '../../../../services/playback/playback.service';
import { SettingsBase } from '../../../../common/settings/settings.base';
import { TrackModels } from '../../../../services/track/track-models';
import { TrackServiceBase } from '../../../../services/track/track.service.base';
import { DialogServiceBase } from '../../../../services/dialog/dialog.service.base';
import { ScrollPositionService } from '../../../../services/scroll-position/scroll-position.service';
import { SearchServiceBase } from '../../../../services/search/search.service.base';
import { BaseVirtualScrollBrowser } from '../base-virtual-scroll-browser';
import { IndexingService } from '../../../../services/indexing/indexing.service';
import { LyricsModel } from '../../../../services/lyrics/lyrics-model';
import { LyricsServiceBase } from '../../../../services/lyrics/lyrics.service.base';
import { PlaybackInformationService } from '../../../../services/playback-information/playback-information.service';
import { PlaybackInformation } from '../../../../services/playback-information/playback-information';
import { TrackModel } from '../../../../services/track/track-model';
import { StringUtils } from '../../../../common/utils/string-utils';
import { PromiseUtils } from '../../../../common/utils/promise-utils';
import { RichLyricsComponent } from '../../now-playing/now-playing-lyrics/rich-lyrics/rich-lyrics.component';

export enum AlbumBrowserViewType {
    Albums = 0,
    Lyrics = 1,
    Smart = 2,
}

@Component({
    selector: 'app-album-browser',
    host: { style: 'display: block; width: 100%; height: 100%; min-height: 0;' },
    templateUrl: './album-browser.component.html',
    styleUrls: ['./album-browser.component.scss'],
    providers: [SelectionWatcher],
    standalone: false,
})
export class AlbumBrowserComponent extends BaseVirtualScrollBrowser implements OnInit, AfterViewInit, OnChanges, OnDestroy {
    private _albums: AlbumModel[] = [];
    private _albumsPersister: BaseAlbumsPersister;
    private availableWidthInPixels: number = 0;
    private destroy$ = new Subject<void>();
    private isDestroyed: boolean = false;
    private lyricsRequestId: number = 0;

    public constructor(
        public trackService: TrackServiceBase,
        public playbackService: PlaybackService,
        public dialogService: DialogServiceBase,
        private applicationService: ApplicationServiceBase,
        private albumRowsGetter: AlbumRowsGetter,
        private nativeElementProxy: NativeElementProxy,
        public selectionWatcher: SelectionWatcher<AlbumModel>,
        public contextMenuOpener: ContextMenuOpener,
        public addToPlaylistMenu: AddToPlaylistMenu,
        public settings: SettingsBase,
        private lyricsService: LyricsServiceBase,
        private playbackInformationService: PlaybackInformationService,
        private logger: Logger,
        scrollPositionService: ScrollPositionService,
        searchService: SearchServiceBase,
        private indexingService: IndexingService,
    ) {
        super(scrollPositionService, searchService);

        this.selectionWatcher.onSelectAll = (): void => {
            this.albumsPersister.setSelectedAlbums(this.selectionWatcher.selectedItems);
        };
    }

    // The menu follows the numeric values of AlbumOrder, except for "recent activity", which comes right after "Z-A".
    public readonly albumOrders: AlbumOrder[] = Object.values(AlbumOrder)
        .filter((x): x is AlbumOrder => typeof x === 'number' && x !== AlbumOrder.byRecentActivity)
        .flatMap((x) => (x === AlbumOrder.byAlbumTitleDescending ? [x, AlbumOrder.byRecentActivity] : [x]));
    public readonly albumOrderKey = albumOrderKey;

    public albumOrderEnum: typeof AlbumOrder = AlbumOrder;
    public albumBrowserViewTypeEnum: typeof AlbumBrowserViewType = AlbumBrowserViewType;
    public selectedViewType: AlbumBrowserViewType = AlbumBrowserViewType.Smart;
    public readonly viewTypes: AlbumBrowserViewType[] = [
        AlbumBrowserViewType.Albums,
        AlbumBrowserViewType.Lyrics,
        AlbumBrowserViewType.Smart,
    ];
    public currentLyrics: LyricsModel | undefined;
    public useCompactYearView: boolean = false;

    public coverImageUrl: string = '';

    public isLoadingLyrics: boolean = false;
    public isLyricsSpinnerVisible: boolean = false;

    // While the next track's lyrics load, the pane stays as it was, so that it does not flicker.
    private keepLyricsPaneOpen: boolean = false;
    private lyricsSpinnerTimeout: ReturnType<typeof setTimeout> | undefined;

    @ViewChild('lyricsBackgroundMenuAnchor', { read: MatMenuTrigger, static: false })
    public lyricsBackgroundMenu: MatMenuTrigger | undefined;

    @ViewChild(RichLyricsComponent) public richLyrics: RichLyricsComponent | undefined;

    public albumCoverSize: number = 130;

    // The space between two covers, in pixels
    public albumSpacing: number = 20;

    public readonly viewTypeKey = (type: AlbumBrowserViewType): string => {
        switch (type) {
            case AlbumBrowserViewType.Albums:
                return 'albums';
            case AlbumBrowserViewType.Lyrics:
                return 'lyrics';
            case AlbumBrowserViewType.Smart:
                return 'smart';
        }
    };

    public get isAlbumsViewVisible(): boolean {
        return this.selectedViewType === AlbumBrowserViewType.Albums || this.selectedViewType === AlbumBrowserViewType.Smart;
    }

    public get isLyricsViewVisible(): boolean {
        return (
            this.selectedViewType === AlbumBrowserViewType.Lyrics ||
            (this.selectedViewType === AlbumBrowserViewType.Smart && (this.hasLyrics || this.keepLyricsPaneOpen))
        );
    }

    public get showCoverBackground(): boolean {
        return (
            // In the split view the cover stays while the pane slides out.
            (this.selectedViewType === AlbumBrowserViewType.Smart || this.hasLyrics || this.keepLyricsPaneOpen) &&
            this.settings.albumBrowserLyricsBackgroundType !== 'coverless' &&
            this.coverImageUrl !== '' &&
            this.coverImageUrl !== Constants.emptyImage
        );
    }

    public get coverBackgroundFilter(): string {
        if (this.settings.albumBrowserLyricsBackgroundType === 'blurred') {
            return `blur(${this.settings.albumBrowserLyricsBlurAmount * 0.4}px) brightness(0.45)`;
        }

        return 'brightness(0.5)';
    }

    public onLyricsContextMenu(event: MouseEvent): void {
        event.preventDefault();

        if (this.lyricsBackgroundMenu != undefined) {
            this.contextMenuOpener.open(this.lyricsBackgroundMenu, event, undefined);
        }
    }

    public setLyricsBackgroundType(type: string): void {
        this.settings.albumBrowserLyricsBackgroundType = type;
    }

    public onBlurAmountChange(blurAmount: number): void {
        this.settings.albumBrowserLyricsBlurAmount = blurAmount;
    }

    private async loadCurrentCoverImageAsync(): Promise<void> {
        const information: PlaybackInformation | undefined = await this.playbackInformationService.getCurrentPlaybackInformationAsync();

        // A track that started in the meantime has already set its own image.
        if (this.coverImageUrl === '') {
            this.coverImageUrl = information?.imageUrl ?? '';
        }
    }

    private get shouldLoadLyrics(): boolean {
        return this.selectedViewType === AlbumBrowserViewType.Lyrics || this.selectedViewType === AlbumBrowserViewType.Smart;
    }

    public applyViewType = (type: AlbumBrowserViewType): void => {
        this.selectedViewType = type;
        this.settings.albumBrowserViewType = type;

        if (this.shouldLoadLyrics) {
            PromiseUtils.noAwait(this.loadLyricsForCurrentTrackAsync());
        }

        if (this.isAlbumsViewVisible) {
            this.refreshAlbumsViewport();
        }
    };

    public get hasLyrics(): boolean {
        return this.currentLyrics != undefined && !StringUtils.isNullOrWhiteSpace(this.currentLyrics.plainText);
    }

    public get hasRichLyrics(): boolean {
        return (
            this.currentLyrics != null &&
            this.currentLyrics.textLines != undefined &&
            this.currentLyrics.textLines.length > 0 &&
            this.currentLyrics.startTimeStamps != undefined &&
            this.currentLyrics.startTimeStamps.length === this.currentLyrics.textLines.length
        );
    }

    public onLyricsTransitionEnd(event: TransitionEvent): void {
        // Only the pane growing or shrinking matters, not the transitions of its content.
        if (event.target !== event.currentTarget || event.propertyName !== 'flex-grow') {
            return;
        }

        // The synced lyrics could not center the current line while the pane was still growing.
        this.richLyrics?.scrollToCurrentLyric(true);
        this.refreshAlbumsViewport();
    }

    public async loadLyricsForCurrentTrackAsync(track?: TrackModel): Promise<void> {
        const requestId: number = ++this.lyricsRequestId;
        let targetTrack: TrackModel | undefined = track ?? this.playbackService.currentTrack;

        if (targetTrack == undefined) {
            const currentInfo: PlaybackInformation | undefined = await this.playbackInformationService.getCurrentPlaybackInformationAsync();

            if (this.isDestroyed || requestId !== this.lyricsRequestId) {
                return;
            }

            targetTrack = currentInfo?.track;
        }

        if (targetTrack == undefined) {
            this.currentLyrics = undefined;
            this.finishLoadingLyrics();
            return;
        }

        if (this.currentLyrics?.track?.path !== targetTrack.path) {
            this.startLoadingLyrics();
        }

        try {
            const lyrics: LyricsModel = await this.lyricsService.getLyricsAsync(targetTrack);

            if (this.isDestroyed || requestId !== this.lyricsRequestId) {
                return;
            }

            this.currentLyrics = lyrics;
        } catch (e: unknown) {
            if (this.isDestroyed || requestId !== this.lyricsRequestId) {
                return;
            }

            this.logger.error(e, 'Could not load lyrics for current track', 'AlbumBrowserComponent', 'loadLyricsForCurrentTrackAsync');
            this.currentLyrics = undefined;
        }

        this.finishLoadingLyrics();
    }

    private startLoadingLyrics(): void {
        this.keepLyricsPaneOpen = this.isLyricsViewVisible;
        this.currentLyrics = undefined;
        this.isLoadingLyrics = true;

        // Lyrics that load quickly should not make a spinner flash by.
        this.clearLyricsSpinner();
        this.lyricsSpinnerTimeout = setTimeout(() => (this.isLyricsSpinnerVisible = true), 300);
    }

    private finishLoadingLyrics(): void {
        this.resetLyricsLoading();

        this.refreshAlbumsViewportIfSmart();
    }

    private resetLyricsLoading(): void {
        this.clearLyricsSpinner();
        this.isLoadingLyrics = false;
        this.keepLyricsPaneOpen = false;
    }

    private clearLyricsSpinner(): void {
        clearTimeout(this.lyricsSpinnerTimeout);
        this.isLyricsSpinnerVisible = false;
    }

    private refreshAlbumsViewportIfSmart(): void {
        if (this.selectedViewType === AlbumBrowserViewType.Smart) {
            this.refreshAlbumsViewport();
        }
    }

    private refreshAlbumsViewport(): void {
        setTimeout(() => {
            if (this.isDestroyed) {
                return;
            }

            this.viewPort?.checkViewportSize();

            if (this.hasAvailableWidthChanged() && this.albumsPersister != undefined) {
                this.orderAlbums();
            }
        }, 0);
    }

    public setAlbumCoverSize(size: number): void {
        this.albumCoverSize = size;
        this.settings.albumCoverSize = size;
        this.orderAlbums();
    }

    public setAlbumSpacing(spacing: number): void {
        this.albumSpacing = spacing;
        this.settings.albumSpacing = spacing;
        this.orderAlbums();
    }

    // The spacing minus the 2px padding on both sides of a cover
    private get albumMarginTotal(): number {
        return this.albumSpacing - 4;
    }

    // Split in whole pixels, to keep the covers sharp
    public get albumMargin(): string {
        const start: number = Math.floor(this.albumMarginTotal / 2);
        const end: number = this.albumMarginTotal - start;

        return `${start}px ${end}px ${end}px ${start}px`;
    }

    // Cover + 4px padding + 46px title/artist + vertical margin
    public get albumRowHeight(): number {
        return this.albumCoverSize + 50 + this.albumMarginTotal;
    }

    public ngOnDestroy(): void {
        this.isDestroyed = true;
        this.clearLyricsSpinner();
        this.disposeScrollPosition(this.scrollPositionKey);

        this.destroy$.next();
        this.destroy$.complete();
    }

    public toggleYearView(): void {
        this.useCompactYearView = !this.useCompactYearView;
        this.settings.useCompactYearView = this.useCompactYearView;
        this.orderAlbums();
    }

    public ngOnChanges(changes: SimpleChanges): void {
        if (changes['albums'] || changes['albumsPersister']) {
            if (this.albumsPersister) {
                this.orderAlbums();
            }
        }
    }

    @ViewChild('albumContextMenuAnchor', { read: MatMenuTrigger, static: false })
    public albumContextMenu: MatMenuTrigger;

    public albumRows: AlbumRow[] = [];

    public selectedAlbumOrder: AlbumOrder;

    @Input()
    public scrollPositionKey: string = 'albums';

    @ViewChild('albumBrowserElement') public albumBrowserElement: ElementRef;

    @ViewChild(CdkVirtualScrollViewport) public viewPort: CdkVirtualScrollViewport;

    public get albumsPersister(): BaseAlbumsPersister {
        return this._albumsPersister;
    }

    @Input()
    public set albumsPersister(v: BaseAlbumsPersister) {
        this._albumsPersister = v;
        this.selectedAlbumOrder = this.albumsPersister.getSelectedAlbumOrder();
    }

    public get albums(): AlbumModel[] {
        return this._albums;
    }

    @Input()
    public set albums(v: AlbumModel[]) {
        this._albums = v;
        this.selectionWatcher.initialize(this.albums, false);
    }

    public get isSortedByYear(): boolean {
        return this.selectedAlbumOrder === AlbumOrder.byYearAscending || this.selectedAlbumOrder === AlbumOrder.byYearDescending;
    }

    public ngOnInit(): void {
        this.useCompactYearView = this.settings.useCompactYearView;
        this.albumCoverSize = this.settings.albumCoverSize;
        this.albumSpacing = this.settings.albumSpacing;
        this.selectedViewType =
            this.settings.albumBrowserViewType === AlbumBrowserViewType.Albums
                ? AlbumBrowserViewType.Albums
                : this.settings.albumBrowserViewType === AlbumBrowserViewType.Lyrics
                  ? AlbumBrowserViewType.Lyrics
                  : AlbumBrowserViewType.Smart;

        if (this.shouldLoadLyrics) {
            PromiseUtils.noAwait(this.loadLyricsForCurrentTrackAsync());
        }

        PromiseUtils.noAwait(this.loadCurrentCoverImageAsync());

        this.indexingService.albumArtworkChanged$.pipe(takeUntil(this.destroy$)).subscribe(({ albumKey, artworkId }) => {
            for (const album of this.albums) {
                if (album.albumKey === albumKey) album.artworkId = artworkId;
            }
        });

        this.playbackInformationService.playingNextTrack$.pipe(takeUntil(this.destroy$)).subscribe((info: PlaybackInformation) => {
            this.coverImageUrl = info?.imageUrl ?? '';

            if (this.shouldLoadLyrics) {
                PromiseUtils.noAwait(this.loadLyricsForCurrentTrackAsync(info?.track));
            }
        });

        this.playbackInformationService.playingPreviousTrack$.pipe(takeUntil(this.destroy$)).subscribe((info: PlaybackInformation) => {
            this.coverImageUrl = info?.imageUrl ?? '';

            if (this.shouldLoadLyrics) {
                PromiseUtils.noAwait(this.loadLyricsForCurrentTrackAsync(info?.track));
            }
        });

        this.playbackInformationService.playingNoTrack$.pipe(takeUntil(this.destroy$)).subscribe(() => {
            this.lyricsRequestId++;
            this.currentLyrics = undefined;
            this.coverImageUrl = '';
            this.resetLyricsLoading();
            this.refreshAlbumsViewportIfSmart();
        });
    }

    public ngAfterViewInit(): void {
        // HACK: avoids a ExpressionChangedAfterItHasBeenCheckedError in DEV mode.
        setTimeout(() => {
            this.initializeScrollPosition(this.viewPort, this.scrollPositionKey);
            this.initializeAvailableWidth();

            if (this.albumRows.length > 0) {
                this.orderAlbums();
            }

            this.applicationService.windowSizeChanged$
                .pipe(debounceTime(Constants.albumsRedrawDelayMilliseconds), takeUntil(this.destroy$))
                .subscribe(() => {
                    if (this.hasAvailableWidthChanged()) {
                        this.orderAlbums();
                    }
                });

            this.applicationService.mouseButtonReleased$
                .pipe(debounceTime(Constants.albumsRedrawDelayMilliseconds), takeUntil(this.destroy$))
                .subscribe(() => {
                    if (this.hasAvailableWidthChanged()) {
                        this.orderAlbums();
                    }
                });
        }, 0);
    }

    public setSelectedAlbums(event: MouseEvent, albumToSelect: AlbumModel): void {
        this.selectionWatcher.setSelectedItems(event, albumToSelect);
        this.albumsPersister.setSelectedAlbums(this.selectionWatcher.selectedItems);
    }

    public get hasSelectedAlbums(): boolean {
        if (this.albumsPersister == undefined) {
            return false;
        }

        return this.albumsPersister.getSelectedAlbums(this.albums).length > 0;
    }

    public clearSelectedAlbums(): void {
        this.selectionWatcher.initialize(
            this.albumRows.flatMap((row) => row.albums),
            false,
        );
        this.albumsPersister.setSelectedAlbums([]);
    }

    public applyAlbumOrder = (albumOrder: AlbumOrder): void => {
        this.selectedAlbumOrder = albumOrder;
        this.albumsPersister.setSelectedAlbumOrder(this.selectedAlbumOrder);
        this.orderAlbums();
    };

    private applySelectedAlbums(): void {
        const selectedAlbums: AlbumModel[] = this.albumsPersister.getSelectedAlbums(this.albums);

        if (selectedAlbums == undefined) {
            return;
        }

        for (const selectedAlbum of selectedAlbums) {
            selectedAlbum.isSelected = true;
        }
    }

    private orderAlbums(): void {
        try {
            const timer = new Timer();
            timer.start();

            this.albumRows = this.albumRowsGetter.getAlbumRows(
                this.availableWidthInPixels,
                this.albums,
                this.selectedAlbumOrder,
                this.useCompactYearView,
                this.albumCoverSize + 4,
                this.albumMarginTotal,
            );
            this.selectionWatcher.setDisplayedItems((this.albumRows ?? []).flatMap((row) => row.albums));
            this.applySelectedAlbums();
            this.restoreScrollPosition(this.viewPort, this.scrollPositionKey, this.albumRows.length > 0);

            timer.stop();

            this.logger.info(
                `Finished ordering albums. Time required: ${timer.elapsedMilliseconds} ms`,
                'AlbumBrowserComponent',
                'orderAlbums',
            );
        } catch (e: unknown) {
            this.logger.error(e, 'Could not order albums', 'AlbumBrowserComponent', 'orderAlbums');
        }
    }

    private initializeAvailableWidth(): void {
        this.availableWidthInPixels = this.nativeElementProxy.getElementWidth(this.albumBrowserElement);
    }

    private hasAvailableWidthChanged(): boolean {
        const newAvailableWidthInPixels: number = this.nativeElementProxy.getElementWidth(this.albumBrowserElement);

        if (this.availableWidthInPixels === newAvailableWidthInPixels) {
            return false;
        }

        this.availableWidthInPixels = newAvailableWidthInPixels;

        return true;
    }

    public onAlbumContextMenu(event: MouseEvent, album: AlbumModel): void {
        this.contextMenuOpener.open(this.albumContextMenu, event, album);
    }

    public async onPlayNextAsync(album: AlbumModel): Promise<void> {
        await this.playbackService.playAlbumNextAsync(album);
    }

    public async onAddToQueueAsync(album: AlbumModel): Promise<void> {
        await this.playbackService.addAlbumToQueueAsync(album);
    }

    public async onShuffleAndPlayAsync(album: AlbumModel): Promise<void> {
        if (album == undefined) {
            return;
        }

        this.playbackService.forceShuffled();
        await this.playbackService.enqueueAndPlayAlbumAsync(album);
    }

    public async onEditAsync(album: AlbumModel): Promise<void> {
        const selectedAlbums: AlbumModel[] = this.selectionWatcher.selectedItems;
        const albumsToEdit: AlbumModel[] = selectedAlbums.length > 0 ? selectedAlbums : [album];

        await this.dialogService.showEditAlbumsAsync(albumsToEdit);
    }

    public async shuffleAllAsync(): Promise<void> {
        if (!this.albums || this.albums.length === 0) {
            return;
        }

        const albumKeys = this.albums.map((album) => album.albumKey);
        const tracks: TrackModels = this.trackService.getTracksForAlbums(albumKeys);

        this.playbackService.forceShuffled();
        await this.playbackService.enqueueAndPlayTracksAsync(tracks.tracks);
    }
}
