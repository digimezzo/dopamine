import { Component } from '@angular/core';
import { RadioViewService } from '../radio-view.service';

@Component({
    selector: 'app-radio-station-list',
    host: { style: 'display: block; height: 100%;' },
    templateUrl: './radio-station-list.component.html',
    styleUrls: ['./radio-station-list.component.scss'],
    standalone: false,
})
export class RadioStationListComponent {
    public constructor(public view: RadioViewService) {}
}
