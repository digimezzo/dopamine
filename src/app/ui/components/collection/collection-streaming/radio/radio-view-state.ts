import { Injectable } from '@angular/core';
import { RadioStation } from '../../../../../data/entities/radio-station';

export type RadioSource = 'favorites' | 'my-stations' | 'recently-played' | 'browse';

/**
 * What is chosen on the radio panes. The panes are destroyed when leaving them, this lasts as long as the application.
 */
@Injectable({ providedIn: 'root' })
export class RadioViewState {
    // Undefined until the Streaming page is opened for the first time
    public selectedSource: RadioSource | undefined;
    public selectedStation: RadioStation | undefined;

    // The filters of Browse, an empty value means any
    public genre: string = '';
    public countryCode: string = '';
    public minimumBitrate: number = 0;
}
