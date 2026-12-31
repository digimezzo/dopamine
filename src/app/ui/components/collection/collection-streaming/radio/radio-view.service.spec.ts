import { IMock, It, Mock, Times } from 'typemoq';
import { Logger } from '../../../../../common/logger';
import { RadioStation } from '../../../../../data/entities/radio-station';
import { DialogServiceBase } from '../../../../../services/dialog/dialog.service.base';
import { PlaybackCoordinator, PlaybackSource } from '../../../../../services/playback/playback-coordinator';
import { RadioStationService } from '../../../../../services/radio/radio-station.service';
import { SearchServiceBase } from '../../../../../services/search/search.service.base';
import { TranslatorServiceBase } from '../../../../../services/translator/translator.service.base';
import { RadioViewState } from './radio-view-state';
import { RadioViewService } from './radio-view.service';

describe('RadioViewService', () => {
    let stationServiceMock: IMock<RadioStationService>;
    let coordinatorMock: IMock<PlaybackCoordinator>;
    let dialogServiceMock: IMock<DialogServiceBase>;
    let activeSource: PlaybackSource;
    let searchText: string;
    let stations: RadioStation[];
    let state: RadioViewState;

    function createStation(radioStationId: number, name: string, isFavorite: number): RadioStation {
        return Object.assign(new RadioStation(name, `http://host/${radioStationId}`), { radioStationId, isFavorite });
    }

    beforeEach(() => {
        activeSource = 'tracks';
        searchText = '';
        state = new RadioViewState();
        stations = [createStation(1, 'Alpha', 0), createStation(2, 'Beta', 0)];
        stationServiceMock = Mock.ofType<RadioStationService>();
        stationServiceMock.setup((x) => x.getStations()).returns(() => stations);
        stationServiceMock.setup((x) => x.getRecentlyPlayedStations()).returns(() => []);
        coordinatorMock = Mock.ofType<PlaybackCoordinator>();
        coordinatorMock.setup((x) => x.activeSource).returns(() => activeSource);
        coordinatorMock.setup((x) => x.currentStation).returns(() => stations[0]);
        coordinatorMock.setup((x) => x.radioStatus).returns(() => 'playing');
        dialogServiceMock = Mock.ofType<DialogServiceBase>();
    });

    function createView(): RadioViewService {
        const searchServiceMock: IMock<SearchServiceBase> = Mock.ofType<SearchServiceBase>();
        searchServiceMock.setup((x) => x.delayedSearchText).returns(() => searchText);

        const view = new RadioViewService(
            stationServiceMock.object,
            coordinatorMock.object,
            dialogServiceMock.object,
            Mock.ofType<TranslatorServiceBase>().object,
            searchServiceMock.object,
            Mock.ofType<Logger>().object,
            state,
        );
        view.initialize();

        return view;
    }

    it('should remember the chosen source and station when the page is opened again', () => {
        stations = [createStation(1, 'Alpha', 1), createStation(2, 'Beta', 0)];
        const view = createView();
        view.selectSource('my-stations');
        view.selectStation(stations[1]);

        const reopened = createView();

        expect(reopened.selectedSource).toEqual('my-stations');
        expect(reopened.selectedStation?.name).toEqual('Beta');
    });

    it('should show my stations when there are no favorites', () => {
        const view = createView();

        expect(view.selectedSource).toEqual('my-stations');
        expect(view.stations.length).toEqual(2);
    });

    it('should show favorites when there are any', () => {
        stations[1].isFavorite = 1;

        const view = createView();

        expect(view.selectedSource).toEqual('favorites');
        expect(view.stations).toEqual([stations[1]]);
    });

    it('should filter the stations on the search text', () => {
        searchText = 'bet';

        expect(createView().stations).toEqual([stations[1]]);
    });

    it('should play a station, and stop it when it is already playing', async () => {
        const view = createView();

        await view.togglePlaybackAsync(stations[0]);
        activeSource = 'radio';
        await view.togglePlaybackAsync(stations[0]);

        coordinatorMock.verify((x) => x.playStationAsync(stations[0]), Times.once());
        coordinatorMock.verify((x) => x.stopStation(), Times.once());
    });

    it('should not add a station when the dialog is cancelled', async () => {
        dialogServiceMock.setup((x) => x.showRadioStationDialogAsync(It.isAny(), '', '')).returns(() => Promise.resolve(undefined));

        await createView().addStationAsync();

        stationServiceMock.verify((x) => x.addStation(It.isAnyString(), It.isAnyString()), Times.never());
    });

    it('should close a station when it is removed', async () => {
        activeSource = 'radio';
        dialogServiceMock.setup((x) => x.showConfirmationDialogAsync(It.isAny(), It.isAny())).returns(() => Promise.resolve(true));

        await createView().removeStationAsync(stations[0]);

        coordinatorMock.verify((x) => x.closeStation(stations[0]), Times.once());
        stationServiceMock.verify((x) => x.removeStation(stations[0]), Times.once());
    });

    it('should save a browsed station when it is made a favorite', () => {
        const view = createView();
        const station = new RadioStation('Found', 'http://host/found');

        view.toggleFavorite(station);

        stationServiceMock.verify((x) => x.saveStation(station, true), Times.once());
    });

    it('should show the details of the playing station when nothing is selected', () => {
        const station = new RadioStation('Playing', 'http://host/playing');
        coordinatorMock.setup((x) => x.radioStation).returns(() => station);
        const view = createView();

        expect(view.detailsStation).toBe(station);
    });

    it('should unselect a selected station on Ctrl+click only', () => {
        const station = new RadioStation('One', 'http://host/one');
        const view = createView();
        view.selectStation(station);

        view.selectStation(station, { ctrlKey: false, metaKey: false } as MouseEvent);
        expect(view.selectedStation).toBeDefined();

        view.selectStation(station, { ctrlKey: true, metaKey: false } as MouseEvent);
        expect(view.selectedStation).toBeUndefined();
    });
});
