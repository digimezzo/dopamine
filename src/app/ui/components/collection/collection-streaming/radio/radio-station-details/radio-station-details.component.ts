import { Component } from '@angular/core';
import { RadioViewService } from '../radio-view.service';

@Component({
    selector: 'app-radio-station-details',
    host: { style: 'display: block; height: 100%;' },
    templateUrl: './radio-station-details.component.html',
    styleUrls: ['./radio-station-details.component.scss'],
    standalone: false,
})
export class RadioStationDetailsComponent {
    public constructor(public view: RadioViewService) {}
}
