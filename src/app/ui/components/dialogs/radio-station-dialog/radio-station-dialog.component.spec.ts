import { MatDialogRef } from '@angular/material/dialog';
import { IMock, It, Mock, Times } from 'typemoq';
import { RadioStationData } from '../../../../services/dialog/radio-station-data';
import { RadioStationDialogComponent } from './radio-station-dialog.component';

describe('RadioStationDialogComponent', () => {
    let dialogRefMock: IMock<MatDialogRef<RadioStationDialogComponent, RadioStationData>>;
    let component: RadioStationDialogComponent;

    beforeEach(() => {
        dialogRefMock = Mock.ofType<MatDialogRef<RadioStationDialogComponent, RadioStationData>>();
        component = new RadioStationDialogComponent(new RadioStationData('title', '', ''), dialogRefMock.object);
    });

    it.each(['', 'host', 'file:///a.pls', 'http://'])('should not accept %j', (url) => {
        component.url = url;
        component.confirm();

        dialogRefMock.verify((x) => x.close(It.isAny()), Times.never());
    });

    it('should use the URL as name when no name is given', () => {
        component.url = ' http://host/a.pls ';
        component.confirm();

        dialogRefMock.verify((x) => x.close(It.is((d) => d?.name === 'http://host/a.pls' && d.url === 'http://host/a.pls')), Times.once());
    });
});
