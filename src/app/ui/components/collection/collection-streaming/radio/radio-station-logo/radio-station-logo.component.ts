import { Component, Input } from '@angular/core';

/**
 * The logo of a station, or the logo of Dopamine when there is none or it cannot be loaded.
 */
@Component({
    selector: 'app-radio-station-logo',
    host: { style: 'display: block' },
    templateUrl: './radio-station-logo.component.html',
    styleUrls: ['./radio-station-logo.component.scss'],
    standalone: false,
})
export class RadioStationLogoComponent {
    private failedUrl: string = '';

    @Input() public url: string | undefined;

    public get hasImage(): boolean {
        return /^https?:\/\//i.test(this.url ?? '') && this.url !== this.failedUrl;
    }

    public setFailed(): void {
        this.failedUrl = this.url ?? '';
    }
}
