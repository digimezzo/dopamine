import { Component, Input, ViewEncapsulation } from '@angular/core';
import { PlaybackQueueDockService } from '../../../../services/playback-queue-dock/playback-queue-dock.service';

/**
 * A collection pane which gets an extra "Playback queue" tab when the queue is pinned.
 */
@Component({
    selector: 'app-dockable-pane',
    host: { style: 'display: flex; flex-direction: column; height: 100%;' },
    templateUrl: './dockable-pane.component.html',
    styleUrls: ['./dockable-pane.component.scss'],
    encapsulation: ViewEncapsulation.None,
    standalone: false,
})
export class DockablePaneComponent {
    public constructor(public dockService: PlaybackQueueDockService) {}

    @Input()
    public contentTitle: string = 'tracks';
}
