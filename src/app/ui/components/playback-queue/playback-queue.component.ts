import { focusTrack } from '../focus-track';
import { Component, ElementRef, HostListener, Input, OnDestroy, OnInit, Optional, ViewChild, ViewEncapsulation } from '@angular/core';
import { MatMenuTrigger } from '@angular/material/menu';
import { Subscription } from 'rxjs';
import { PlaybackStarted } from '../../../services/playback/playback-started';
import { TrackModel } from '../../../services/track/track-model';
import { PlaybackService } from '../../../services/playback/playback.service';
import { PlaybackIndicationServiceBase } from '../../../services/playback-indication/playback-indication.service.base';
import { NavigationServiceBase } from '../../../services/navigation/navigation.service.base';
import { SelectionWatcher } from '../selection-watcher';
import { ContextMenuOpener } from '../context-menu-opener';
import { SearchServiceBase } from '../../../services/search/search.service.base';
import { StringUtils } from '../../../common/utils/string-utils';
import { CdkVirtualScrollViewport } from '@angular/cdk/scrolling';
import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { SettingsBase } from '../../../common/settings/settings.base';
import { AddToPlaylistMenu } from '../add-to-playlist-menu';
import { DialogServiceBase } from '../../../services/dialog/dialog.service.base';
import { FileServiceBase } from '../../../services/file/file.service.base';
import { Router } from '@angular/router';
import { MatDrawer } from '@angular/material/sidenav';
import { PlaybackQueueDockService } from '../../../services/playback-queue-dock/playback-queue-dock.service';

@Component({
    selector: 'app-playback-queue',
    host: { style: 'display: block' },
    templateUrl: './playback-queue.component.html',
    styleUrls: ['./playback-queue.component.scss'],
    encapsulation: ViewEncapsulation.None,
    providers: [SelectionWatcher],
    standalone: false
})
export class PlaybackQueueComponent implements OnInit, OnDestroy {
    private subscription: Subscription = new Subscription();
    private _shouldShowList: boolean = false;
    // Must match the duration of the fade out animation
    private static readonly highlightDurationMilliseconds: number = 2500;
    private highlightTimeoutId: ReturnType<typeof setTimeout> | undefined;
    private highlightedTracks: Set<TrackModel> = new Set();

    public constructor(
        public playbackService: PlaybackService,
        public addToPlaylistMenu: AddToPlaylistMenu,
        public contextMenuOpener: ContextMenuOpener,
        public selectionWatcher: SelectionWatcher<TrackModel>,
        private playbackIndicationService: PlaybackIndicationServiceBase,
        private navigationService: NavigationServiceBase,
        private searchService: SearchServiceBase,
        public settings: SettingsBase,
        private dockService: PlaybackQueueDockService,
        private router: Router,
        private fileService: FileServiceBase,
        private dialogService: DialogServiceBase,
        @Optional() private drawer: MatDrawer | null,
    ) {}

    @Input()
    public isDocked: boolean = false;

    @ViewChild('trackContextMenuAnchor', { read: MatMenuTrigger, static: false })
    public trackContextMenu: MatMenuTrigger;

    private viewport?: CdkVirtualScrollViewport;
    private focusAfterRefresh: boolean = false;

    @ViewChild(CdkVirtualScrollViewport)
    public set viewPort(value: CdkVirtualScrollViewport | undefined) {
        this.viewport = value;
        if (value && this.focusAfterRefresh) {
            this.focusAfterRefresh = false;
            requestAnimationFrame(() => this.focusPlayingTrack());
        }
    }

    public get viewPort(): CdkVirtualScrollViewport | undefined {
        return this.viewport;
    }

    // Focuses the search box as soon as it appears
    @ViewChild('searchInput')
    public set searchInput(input: ElementRef<HTMLInputElement> | undefined) {
        input?.nativeElement.focus();
    }

    public searchText: string = '';
    public isSearchShown: boolean = false;
    public isDropTarget: boolean = false;

    public get canPin(): boolean {
        // Only the collection and now playing have a place to pin the queue to
        return !this.isDocked && (this.router.url.startsWith('/collection') || this.router.url.startsWith('/nowplaying'));
    }

    public async playQueuedTrackAsync(track: TrackModel, event: MouseEvent): Promise<void> {
        await this.playbackService.playQueuedTrackAsync(track);
        if (!event.isTrusted && !this.isDocked) {
            await this.drawer?.close();
        }
    }

    public pin(): void {
        this.dockService.pin();
        void this.drawer?.close();
    }

    public unpin(): void {
        this.dockService.unpin();
    }

    public get shouldShowList(): boolean {
        return this._shouldShowList;
    }

    public get filteredTracks(): TrackModel[] {
        const queueTracks: TrackModel[] = this.playbackService.playbackQueue.tracks;

        if (StringUtils.isNullOrWhiteSpace(this.searchText)) {
            return queueTracks;
        }

        return queueTracks.filter((track: TrackModel) => {
            const textToSearch: string = [
                track.title,
                track.albumTitle,
                track.albumArtists,
                track.artists,
                track.fileName,
                track.year.toString(),
                track.genres,
            ].join(' ');

            return this.searchService.matchesSearchText(textToSearch, this.searchText);
        });
    }

    public toggleSearch(): void {
        if (this.isSearchShown) {
            this.closeSearch();
        } else {
            this.isSearchShown = true;
        }
    }

    public closeSearch(): void {
        // A closed search box must not keep filtering the queue
        this.clearSearchText();
        this.isSearchShown = false;
    }

    public get hasSearchText(): boolean {
        return !StringUtils.isNullOrWhiteSpace(this.searchText);
    }

    public get trackItemSize(): number {
        return this.settings.useCompactTrackListView ? 32 : 46;
    }

    public ngOnDestroy(): void {
        this.subscription.unsubscribe();
        clearTimeout(this.highlightTimeoutId);
    }

    public ngOnInit(): void {
        this.subscription.add(
            this.playbackService.playbackStarted$.subscribe((playbackStarted: PlaybackStarted) => {
                const queueTracks: TrackModel[] = this.playbackService.playbackQueue.tracks;
                this.playbackIndicationService.clearPlayingTrack(queueTracks);
                this.playbackIndicationService.setPlayingTrack(queueTracks, playbackStarted.currentTrack);
            }),
        );

        this.subscription.add(
            this.navigationService.refreshPlaybackQueueListRequested$.subscribe(() => {
                // HACK: thanks to Angular for breaking cdk virtual scroll or the drawer (who knows, do they even know themselves?)
                // After Angular 14, the cdk virtual scroll does not render all items when opening the drawer. A resize of the window
                // with the drawer open, fixes drawing of all items in the list. This hack is an automatic workaround.
                // I'm honestly very sick if this. Angular updates and deprecates their versions so quickly, forcing us to upgrade.
                // But with each upgrade, something major breaks. I'm wasting countless days/weeks on such issues.
                this.refreshList();
            }),
        );

        // A docked queue is not opened through the drawer, so nothing requests a refresh for it.
        if (this.isDocked) {
            this.refreshList();
        }
    }

    public onDragOver(event: DragEvent): void {
        if (event.dataTransfer?.types.includes('Files')) {
            event.preventDefault();
            this.isDropTarget = true;
        }
    }

    public onDragLeave(event: DragEvent): void {
        // Also fires when moving between children of the queue
        if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) {
            this.isDropTarget = false;
        }
    }

    public async onDropAsync(event: DragEvent): Promise<void> {
        this.isDropTarget = false;

        if (!event.dataTransfer?.types.includes('Files')) {
            return;
        }

        // Stops the window from replacing the queue with the dropped files
        event.preventDefault();
        event.stopPropagation();

        const previousNumberOfTracks: number = this.playbackService.playbackQueue.tracks.length;

        await this.fileService.addDroppedFilesToQueueAsync(Array.from(event.dataTransfer.files));
        this.selectionWatcher.initialize(this.playbackService.playbackQueue.tracks);

        if (this.playbackService.playbackQueue.tracks.length > previousNumberOfTracks) {
            this.scrollToAddedTracks(previousNumberOfTracks);
            this.highlightTracks(this.playbackService.playbackQueue.tracks.slice(previousNumberOfTracks));
        }
    }

    public isHighlighted(track: TrackModel): boolean {
        return this.highlightedTracks.has(track);
    }

    private highlightTracks(tracks: TrackModel[]): void {
        clearTimeout(this.highlightTimeoutId);
        this.highlightedTracks = new Set(tracks);
        this.highlightTimeoutId = setTimeout(() => this.highlightedTracks.clear(), PlaybackQueueComponent.highlightDurationMilliseconds);
    }

    private scrollToAddedTracks(firstAddedTrackIndex: number): void {
        // A search filter could hide the added tracks
        this.clearSearchText();

        // Waits until the list contains the added tracks
        setTimeout(() => this.viewPort?.scrollToIndex(firstAddedTrackIndex, 'smooth'));
    }

    private refreshList(): void {
        this._shouldShowList = false;
        setTimeout(() => {
            this._shouldShowList = true;
        }, 250);

        this.selectionWatcher.initialize(this.playbackService.playbackQueue.tracks);
    }

    public setSelectedTracks(event: MouseEvent, trackToSelect: TrackModel): void {
        this.selectionWatcher.setSelectedItems(event, trackToSelect);
    }

    public onTrackContextMenu(event: MouseEvent, track: TrackModel): void {
        this.contextMenuOpener.open(this.trackContextMenu, event, track);
    }

    public onRemoveFromQueue(): void {
        this.playbackService.removeFromQueue(this.selectionWatcher.selectedItems);
    }

    @HostListener('document:keydown', ['$event'])
    public onDeleteKeyDown(event: KeyboardEvent): void {
        // Mac keyboards send Backspace for their delete key
        const isDelete: boolean = event.key === 'Delete' || (event.key === 'Backspace' && navigator.platform.startsWith('Mac'));

        // A global shortcut which uses this key has already handled the event
        if (!isDelete || event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
            return;
        }

        // The key must keep its normal meaning in text boxes, dialogs and menus
        const target: HTMLElement | null = event.target as HTMLElement | null;

        if (target?.closest?.('input, textarea, select, [contenteditable], .cdk-overlay-container') != undefined) {
            return;
        }

        // A closed drawer still exists, but its queue is not visible
        const isHidden: boolean = !this.isDocked && this.drawer != undefined && !this.drawer.opened;

        if (isHidden || !this.selectionWatcher.isActive || this.selectionWatcher.selectedItems.length === 0) {
            return;
        }

        event.preventDefault();
        this.onRemoveFromQueue();
    }

    public async onShowInformationAsync(): Promise<void> {
        const tracks: TrackModel[] = this.selectionWatcher.selectedItems;

        if (tracks.length > 0) {
            await this.dialogService.showTrackInformationAsync(tracks[0]);
        }
    }

    public clearQueue(): void {
        this.playbackService.clearQueue();
    }

    public clearSearchText(): void {
        this.searchText = '';
    }

    public focusPlayingTrack(): void {
        this.closeSearch();
        if (!this.viewPort) {
            this.focusAfterRefresh = true;
            return;
        }

        this.viewPort.checkViewportSize();
        const tracks = this.filteredTracks;
        const index = tracks.findIndex((track) => track.isPlaying);
        if (tracks.length > 0) {
            focusTrack(this.viewPort, Math.max(index, 0));
        } else {
            this.viewPort.elementRef.nativeElement.focus();
        }
    }

    public scrollToPlayingTrack(): void {
        const tracks: TrackModel[] = this.filteredTracks;
        const playingTrackIndex: number = tracks.findIndex((t) => t.isPlaying);

        if (playingTrackIndex < 0 || this.viewPort == undefined) {
            return;
        }

        setTimeout(() => this.viewPort?.scrollToIndex(Math.max(playingTrackIndex - 1, 0), 'smooth'));
    }

    public get canReorderQueue(): boolean {
        return !this.hasSearchText;
    }

    public dropTrack(event: CdkDragDrop<TrackModel[]>): void {
        if (!this.canReorderQueue) {
            return;
        }

        // With CDK virtual scroll, drag event indices are relative to the rendered rows, not the full
        // list. Derive the real source index from the dragged track and apply the same displacement.
        const previousIndex: number = this.filteredTracks.indexOf(event.item.data as TrackModel);

        if (previousIndex < 0) {
            return;
        }

        const currentIndex: number = previousIndex + (event.currentIndex - event.previousIndex);

        this.playbackService.reorderQueue(previousIndex, currentIndex);
        this.selectionWatcher.initialize(this.playbackService.playbackQueue.tracks);
    }
}
