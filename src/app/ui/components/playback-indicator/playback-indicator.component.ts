import { Component, Input, ViewEncapsulation } from '@angular/core';
import { AppearanceServiceBase } from '../../../services/appearance/appearance.service.base';
import { PlaybackService } from '../../../services/playback/playback.service';

@Component({
    selector: 'app-playback-indicator',
    host: { style: 'display: block' },
    templateUrl: './playback-indicator.component.html',
    styleUrls: ['./playback-indicator.component.scss'],
    encapsulation: ViewEncapsulation.None,
    standalone: false
})
export class PlaybackIndicatorComponent {
    public constructor(
        public appearanceService: AppearanceServiceBase,
        private playbackService: PlaybackService,
    ) {}

    @Input()
    public isSelected: boolean;

    // isPlaying stays true while paused, so canPause is used instead.
    public get isPaused(): boolean {
        return !this.playbackService.canPause;
    }
}
