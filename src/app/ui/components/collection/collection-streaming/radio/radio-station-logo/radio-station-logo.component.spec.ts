import { RadioStationLogoComponent } from './radio-station-logo.component';

describe('RadioStationLogoComponent', () => {
    it('should only show web images which can be loaded', () => {
        const logo = new RadioStationLogoComponent();

        logo.url = 'file:///etc/logo.png';
        expect(logo.hasImage).toBeFalsy();

        logo.url = 'https://host/logo.png';
        expect(logo.hasImage).toBeTruthy();

        logo.setFailed();
        expect(logo.hasImage).toBeFalsy();

        logo.url = 'https://host/other.png';
        expect(logo.hasImage).toBeTruthy();
    });
});
