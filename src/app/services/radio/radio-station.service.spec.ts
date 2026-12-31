import { Logger } from '../../common/logger';
import { IMock, It, Mock, Times } from 'typemoq';
import { DateTime } from '../../common/date-time';
import { RadioStation } from '../../data/entities/radio-station';
import { RadioStationRepositoryBase } from '../../data/repositories/radio-station-repository.base';
import { RadioStationService } from './radio-station.service';

describe('RadioStationService', () => {
    let repositoryMock: IMock<RadioStationRepositoryBase>;
    let service: RadioStationService;

    beforeEach(() => {
        repositoryMock = Mock.ofType<RadioStationRepositoryBase>();
        service = new RadioStationService(repositoryMock.object, new DateTime(), Mock.ofType<Logger>().object);
    });

    function createStation(radioStationId: number, isSaved: number): RadioStation {
        return Object.assign(new RadioStation('old', 'http://host/a'), { radioStationId, isSaved });
    }

    function setupExisting(station: RadioStation): void {
        repositoryMock.setup((x) => x.getRadioStationBySourceUrl(station.sourceUrl)).returns(() => station);
    }

    it('should add a new station as saved', () => {
        service.addStation('name', 'http://host/a');

        repositoryMock.verify(
            (x) => x.addRadioStation(It.is((s) => s.name === 'name' && s.isSaved === 1 && s.dateAdded > 0)),
            Times.once(),
        );
    });

    it('should save an existing station instead of adding it twice', () => {
        setupExisting(createStation(1, 0));

        service.addStation('name', 'http://host/a');

        repositoryMock.verify((x) => x.updateRadioStation(It.is((s) => s.name === 'name' && s.isSaved === 1)), Times.once());
        repositoryMock.verify((x) => x.addRadioStation(It.isAny()), Times.never());
    });

    it('should not give a station the URL of another saved station', () => {
        setupExisting(createStation(2, 1));

        expect(service.updateStation(createStation(1, 1), 'name', 'http://host/a')).toBeFalsy();
        repositoryMock.verify((x) => x.updateRadioStation(It.isAny()), Times.never());
    });

    it('should replace a station which was only played when taking its URL', () => {
        setupExisting(createStation(2, 0));

        expect(service.updateStation(createStation(1, 1), 'name', 'http://host/a')).toBeTruthy();
        repositoryMock.verify((x) => x.deleteRadioStation(2), Times.once());
        repositoryMock.verify((x) => x.updateRadioStation(It.is((s) => s.radioStationId === 1)), Times.once());
    });

    it('should toggle favorite', () => {
        service.toggleFavorite(createStation(1, 1));

        repositoryMock.verify((x) => x.updateRadioStation(It.is((s) => s.isFavorite === 1)), Times.once());
    });
});
