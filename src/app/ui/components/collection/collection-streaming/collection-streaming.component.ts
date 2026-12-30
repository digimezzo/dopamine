import { Component, OnInit } from '@angular/core';
import { SplitGutterInteractionEvent } from 'angular-split';
import { SettingsBase } from '../../../../common/settings/settings.base';
import { RadioViewService } from './radio/radio-view.service';

/**
 * The panes of the Streaming page. Each type of streaming brings its own list and details.
 */
@Component({
    selector: 'app-collection-streaming',
    host: { style: 'display: block; width: 100%;' },
    templateUrl: './collection-streaming.component.html',
    styleUrls: ['./collection-streaming.component.scss'],
    providers: [RadioViewService],
    standalone: false,
})
export class CollectionStreamingComponent implements OnInit {
    public constructor(
        public radio: RadioViewService,
        private settings: SettingsBase,
    ) {}

    public leftPaneSize: number = this.settings.streamingLeftPaneWidthPercent;
    public centerPaneSize: number = 100 - this.settings.streamingLeftPaneWidthPercent - this.settings.streamingRightPaneWidthPercent;
    public rightPaneSize: number = this.settings.streamingRightPaneWidthPercent;

    public ngOnInit(): void {
        this.radio.initialize();
    }

    public splitDragEnd(event: SplitGutterInteractionEvent): void {
        this.leftPaneSize = <number>event.sizes[0];
        this.centerPaneSize = <number>event.sizes[1];
        this.rightPaneSize = <number>event.sizes[2];
        this.settings.streamingLeftPaneWidthPercent = this.leftPaneSize;
        this.settings.streamingRightPaneWidthPercent = this.rightPaneSize;
    }
}
