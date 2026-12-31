import { CollectionTracksTableComponent } from './collection-tracks-table/collection-tracks-table.component';
import { SplitGutterInteractionEvent } from 'angular-split';
import { SettingsBase } from '../../../../common/settings/settings.base';
import { PlaybackQueueDockService } from '../../../../services/playback-queue-dock/playback-queue-dock.service';
import { Component, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { Subscription, take } from 'rxjs';
import { Constants } from '../../../../common/application/constants';
import { Logger } from '../../../../common/logger';
import { PromiseUtils } from '../../../../common/utils/promise-utils';
import { TrackModels } from '../../../../services/track/track-models';
import { SearchServiceBase } from '../../../../services/search/search.service.base';
import { TrackServiceBase } from '../../../../services/track/track.service.base';
import { CollectionServiceBase } from '../../../../services/collection/collection.service.base';
import { SelectionWatcher } from '../../selection-watcher';
import { SchedulerBase } from '../../../../common/scheduling/scheduler.base';
import { IndexingService } from '../../../../services/indexing/indexing.service';

@Component({
    selector: 'app-collection-tracks',
    host: { style: 'display: block; width: 100%;' },
    templateUrl: './collection-tracks.component.html',
    styleUrls: ['./collection-tracks.component.scss'],
    providers: [SelectionWatcher],
    standalone: false
})
export class CollectionTracksComponent implements OnInit, OnDestroy {
    private subscription: Subscription = new Subscription();

    public constructor(
        public searchService: SearchServiceBase,
        private trackService: TrackServiceBase,
        private collectionService: CollectionServiceBase,
        private indexingService: IndexingService,
        private scheduler: SchedulerBase,
        private logger: Logger,
        public dockService: PlaybackQueueDockService,
        private settings: SettingsBase,
    ) {}

    @ViewChild(CollectionTracksTableComponent) public table: CollectionTracksTableComponent;
    private focusAfterLoad: boolean = false;

    public focusPlayingTrack(): void {
        if (this.searchService.hasSearchText || this.searchService.delayedSearchText) {
            this.subscription.add(this.searchService.delayedSearchTextChanged$.pipe(take(1)).subscribe(() => {
                this.focusPlayingTrack();
            }));
            this.searchService.searchText = '';
            return;
        }
        if (this.tracks.tracks.length === 0) {
            this.focusAfterLoad = true;
            return;
        }

        requestAnimationFrame(() => this.table?.focusPlayingTrack());
    }

    public tracks: TrackModels = new TrackModels();

    public queuePaneSize: number = 25;

    public splitDragEnd(event: SplitGutterInteractionEvent): void {
        this.queuePaneSize = <number>event.sizes[1];
        this.settings.playbackQueuePaneWidthPercent = this.queuePaneSize;
    }

    public ngOnDestroy(): void {
        this.subscription.unsubscribe();
        this.clearLists();
    }

    public async ngOnInit(): Promise<void> {
        this.queuePaneSize = this.settings.playbackQueuePaneWidthPercent;

        this.subscription.add(
            this.collectionService.collectionChanged$.subscribe(() => {
                PromiseUtils.noAwait(this.fillListsAsync());
            }),
        );

        this.subscription.add(
            this.indexingService.indexingFinished$.subscribe(() => {
                PromiseUtils.noAwait(this.fillListsAsync());
            }),
        );

        await this.fillListsAsync();
    }

    private async fillListsAsync(): Promise<void> {
        await this.scheduler.sleepAsync(Constants.longListLoadDelayMilliseconds);

        try {
            await this.scheduler.sleepAsync(Constants.shortListLoadDelayMilliseconds);
            this.getTracks();
        } catch (e: unknown) {
            this.logger.error(e, 'Could not fill lists', 'CollectionTracksComponent', 'fillListsAsync');
        }
    }

    private clearLists(): void {
        this.tracks = new TrackModels();
    }

    private getTracks(): void {
        this.tracks = this.trackService.getVisibleTracks();
        if (this.focusAfterLoad) {
            this.focusAfterLoad = false;
            requestAnimationFrame(() => this.table?.focusPlayingTrack());
        }
    }
}
