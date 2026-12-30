import { RadioStation } from '../../../../../../data/entities/radio-station';
import { RadioStationRowComponent } from './radio-station-row.component';

describe('RadioStationRowComponent', () => {
    function createRow(station: Partial<RadioStation>): RadioStationRowComponent {
        const row = new RadioStationRowComponent();
        row.station = Object.assign(new RadioStation('Name', 'https://host.example/stream'), station);

        return row;
    }

    it('should show two genres and the country', () => {
        expect(createRow({ genre: 'jazz, blues, soul', country: 'BE' }).details).toEqual('jazz, blues · BE');
    });

    it('should show the server when nothing else is known', () => {
        expect(createRow({}).details).toEqual('host.example');
    });
});
