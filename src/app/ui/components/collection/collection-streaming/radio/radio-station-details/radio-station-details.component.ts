import { Component, OnDestroy } from '@angular/core';
import { Logger } from '../../../../../../common/logger';
import { RadioStation } from '../../../../../../data/entities/radio-station';
import { RadioViewService } from '../radio-view.service';
import { SettingsBase } from '../../../../../../common/settings/settings.base';
import { RadioStationService } from '../../../../../../services/radio/radio-station.service';
import { getListeningTimeParts, ListeningTimePart } from './listening-time';

// Some stations have dozens of tags
const MAXIMUM_TAGS = 6;
const COPIED_MILLISECONDS = 2000;

@Component({
    selector: 'app-radio-station-details',
    host: { style: 'display: block; height: 100%;' },
    templateUrl: './radio-station-details.component.html',
    styleUrls: ['./radio-station-details.component.scss'],
    standalone: false,
})
export class RadioStationDetailsComponent implements OnDestroy {
    private copiedTimeout: ReturnType<typeof setTimeout> | undefined;

    public constructor(
        public view: RadioViewService,
        private logger: Logger,
        private radioStationService: RadioStationService,
        private settings: SettingsBase,
    ) {}

    // The URL which was just copied, to confirm it on screen
    public copiedUrl: string = '';

    public ngOnDestroy(): void {
        clearTimeout(this.copiedTimeout);
    }

    public getTags(station: RadioStation): string[] {
        return station.genre
            .split(',')
            .map((x) => x.trim())
            .filter((x) => x !== '')
            .slice(0, MAXIMUM_TAGS);
    }

    public getProperties(station: RadioStation): string {
        const bitrate: string = station.bitrate > 0 ? `${String(station.bitrate)} kbps` : '';

        return [station.country, station.codec, bitrate].filter((x) => x !== '').join(' · ');
    }

    public getListeningTime(station: RadioStation): ListeningTimePart[] {
        return getListeningTimeParts(this.radioStationService.getSecondsPlayed(station.sourceUrl), this.settings.language);
    }

    public async copyUrlAsync(station: RadioStation): Promise<void> {
        try {
            await navigator.clipboard.writeText(station.sourceUrl);
        } catch (e: unknown) {
            this.logger.error(e, 'Could not copy the URL', 'RadioStationDetailsComponent', 'copyUrlAsync');
            return;
        }

        this.copiedUrl = station.sourceUrl;
        clearTimeout(this.copiedTimeout);
        this.copiedTimeout = setTimeout(() => (this.copiedUrl = ''), COPIED_MILLISECONDS);
    }
}
