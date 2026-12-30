import { Mock } from 'typemoq';
import { Logger } from '../../../../../../common/logger';
import { RadioStation } from '../../../../../../data/entities/radio-station';
import { RadioViewService } from '../radio-view.service';
import { RadioStationDetailsComponent } from './radio-station-details.component';

describe('RadioStationDetailsComponent', () => {
    const component = new RadioStationDetailsComponent(Mock.ofType<RadioViewService>().object, Mock.ofType<Logger>().object);
    const station = Object.assign(new RadioStation('Name', 'http://host/stream'), {
        genre: 'a, b, c, d, e, f, g',
        country: 'BE',
        bitrate: 128,
    });

    it('should show at most six tags', () => {
        expect(component.getTags(station)).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
    });

    it('should show only the known properties', () => {
        expect(component.getProperties(station)).toEqual('BE · 128 kbps');
    });
});
