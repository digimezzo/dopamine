import { Component, Input, ViewEncapsulation } from '@angular/core';
import { LyricsModel } from '../../../../../services/lyrics/lyrics-model';
import { SettingsBase } from '../../../../../common/settings/settings.base';

@Component({
    selector: 'app-plain-lyrics',
    host: { style: 'display: block; width: 100%; height: 100%;' },
    templateUrl: './plain-lyrics.component.html',
    styleUrls: ['./plain-lyrics.component.scss'],
    encapsulation: ViewEncapsulation.None,
    standalone: false,
})
export class PlainLyricsComponent {
    @Input() public lyrics: LyricsModel | undefined;
    @Input() public fontSize: number = 1.5;
    @Input() public alignment: string = '';
    @Input() public forceWhiteText: boolean = false;

    public constructor(private settings: SettingsBase) {}

    public get fontSizeInVmin(): string {
        return `${this.fontSize * 1.5}vmin`;
    }

    public get currentAlignment(): string {
        if (this.alignment !== '') {
            return this.alignment;
        }

        if (this.settings.miniPlayerLyricsAlignment !== '') {
            return this.settings.miniPlayerLyricsAlignment;
        }

        return 'center';
    }
}
