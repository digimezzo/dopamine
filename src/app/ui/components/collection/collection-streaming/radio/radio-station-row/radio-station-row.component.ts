import { Component, Input } from '@angular/core';
import { RadioStation } from '../../../../../../data/entities/radio-station';
import { RadioPlayerStatus } from '../../../../../../services/playback/audio-player/radio-player';

@Component({
    selector: 'app-radio-station-row',
    host: { style: 'display: block' },
    templateUrl: './radio-station-row.component.html',
    styleUrls: ['./radio-station-row.component.scss'],
    standalone: false,
})
export class RadioStationRowComponent {
    @Input() public station: RadioStation;
    @Input() public isSelected: boolean = false;
    @Input() public status: RadioPlayerStatus = 'stopped';

    public get isActive(): boolean {
        return this.status === 'connecting' || this.status === 'playing';
    }

    // The genres and country, or else the server, so that every row has a second line
    public get details(): string {
        const genres: string = (this.station.genre ?? '').split(', ').slice(0, 2).join(', ');
        const details: string = [genres, this.station.country ?? ''].filter((x) => x !== '').join(' · ');

        return details !== '' ? details : this.station.sourceUrl.replace(/^[a-z]+:\/\//i, '').split('/')[0];
    }
}
