import { Component, Input, ViewEncapsulation } from '@angular/core';
import { LyricsModel } from '../../../../../services/lyrics/lyrics-model';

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
    @Input() public minFontSizePx: number = 0;
    @Input() public alignment: string = '';
    @Input() public forceWhiteText: boolean = false;

    public get fontSizeInVmin(): string {
        return `${Math.round(this.fontSize * 1.5 * 100) / 100}vmin`;
    }

    public get resolvedFontSize(): string {
        if (this.minFontSizePx > 0) {
            return `max(${this.minFontSizePx}px, ${this.fontSizeInVmin})`;
        }

        return this.fontSizeInVmin;
    }

    public get currentAlignment(): string {
        if (this.alignment !== '') {
            return this.alignment;
        }

        return 'left';
    }
}
