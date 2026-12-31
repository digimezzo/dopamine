import { Mock } from 'typemoq';
import { Logger } from '../../../../../../common/logger';
import { DesktopBase } from '../../../../../../common/io/desktop.base';
import { RadioStation } from '../../../../../../data/entities/radio-station';
import { RadioViewService } from '../radio-view.service';
import { RadioStationDetailsComponent } from './radio-station-details.component';
import { SettingsBase } from '../../../../../../common/settings/settings.base';
import { RadioStationService } from '../../../../../../services/radio/radio-station.service';
import { getListeningTimeParts } from './listening-time';

describe('RadioStationDetailsComponent', () => {
    const component = new RadioStationDetailsComponent(
        Mock.ofType<RadioViewService>().object,
        Mock.ofType<Logger>().object,
        Mock.ofType<RadioStationService>().object,
        Mock.ofType<SettingsBase>().object,
        Mock.ofType<DesktopBase>().object,
    );
    const station = Object.assign(new RadioStation('Name', 'http://host/stream'), {
        genre: 'a, b, c, d, e, f, g',
        country: 'BE',
        bitrate: 128,
    });

    it('should show at most six tags', () => {
        expect(component.getTags(station)).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
    });

    it('should show the listening time in hours and minutes', () => {
        expect(getListeningTimeParts(45030, 'en').map((x) => x.value)).toEqual(['12', '30']);
        expect(getListeningTimeParts(7200, 'en').map((x) => x.value)).toEqual(['2']);
        expect(getListeningTimeParts(59, 'en')).toEqual([]);
    });

    it('should only offer websites which are web pages', () => {
        const withHomepage = (homepageUrl: string): RadioStation => Object.assign(new RadioStation('Name', 'url'), { homepageUrl });

        expect(component.hasWebsite(withHomepage('https://br3.de'))).toBeTruthy();
        expect(component.hasWebsite(withHomepage('file:///etc/passwd'))).toBeFalsy();
        expect(component.hasWebsite(withHomepage(''))).toBeFalsy();
    });

    it('should show only the known properties', () => {
        expect(component.getProperties(station)).toEqual('BE · 128 kbps');
    });
});
