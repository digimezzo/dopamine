import { map } from 'rxjs';
import { Component, Input, ViewEncapsulation } from '@angular/core';
import { LoopMode } from '../../../services/playback/loop-mode';
import { PlaybackCoordinator } from '../../../services/playback/playback-coordinator';
import { PlaybackService } from '../../../services/playback/playback.service';
import { MidiSynthesisProgress } from '../../../services/playback/midi/midi-synthesis-progress';
import { SettingsBase } from '../../../common/settings/settings.base';

@Component({
    selector: 'app-playback-controls',
    host: { style: 'display: block' },
    templateUrl: './playback-controls.component.html',
    styleUrls: ['./playback-controls.component.scss'],
    encapsulation: ViewEncapsulation.None,
    standalone: false,
})
export class PlaybackControlsComponent {
    public constructor(
        public playbackService: PlaybackService,
        public playbackCoordinator: PlaybackCoordinator,
        public settings: SettingsBase,
    ) {}

    // Tighter button spacing, used by the cover player which has limited width
    @Input() public canCompact: boolean = false;

    // Wrapped in an object, because the template would hide the ring at 0 percent otherwise
    public synthesisProgress$ = MidiSynthesisProgress.progress$.pipe(
        map((percentage) => (percentage == undefined ? undefined : { percentage })),
    );

    // This is required to use enum values in the template
    public loopModeEnum: typeof LoopMode = LoopMode;
}
