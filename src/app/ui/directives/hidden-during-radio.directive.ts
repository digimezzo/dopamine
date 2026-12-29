import { Directive, HostBinding } from '@angular/core';
import { PlaybackCoordinator } from '../../services/playback/playback-coordinator';

/**
 * For things which only make sense for tracks, like progress. Hides without changing the layout.
 */
@Directive({ selector: '[appHiddenDuringRadio]', standalone: false })
export class HiddenDuringRadioDirective {
    public constructor(private playbackCoordinator: PlaybackCoordinator) {}

    @HostBinding('style.visibility')
    public get visibility(): string | null {
        return this.playbackCoordinator.radioStation != undefined ? 'hidden' : null;
    }
}
