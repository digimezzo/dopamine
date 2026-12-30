import { IMock, It, Mock, Times } from 'typemoq';
import { Logger } from '../../../../common/logger';
import { SettingsBase } from '../../../../common/settings/settings.base';
import { RadioStation } from '../../../../data/entities/radio-station';
import { DialogServiceBase } from '../../../../services/dialog/dialog.service.base';
import { PlaybackCoordinator, PlaybackSource } from '../../../../services/playback/playback-coordinator';
import { RadioStationService } from '../../../../services/radio/radio-station.service';
import { SearchServiceBase } from '../../../../services/search/search.service.base';
import { TranslatorServiceBase } from '../../../../services/translator/translator.service.base';
import { CollectionStreamingComponent } from './collection-streaming.component';

describe('CollectionStreamingComponent', () => {
    let stationServiceMock: IMock<RadioStationService>;
    let coordinatorMock: IMock<PlaybackCoordinator>;
    let dialogServiceMock: IMock<DialogServiceBase>;
    let activeSource: PlaybackSource;
    let searchText: string;
    let stations: RadioStation[];

    function createStation(radioStationId: number, name: string, isFavorite: number): RadioStation {
        return Object.assign(new RadioStation(name, `http://host/${radioStationId}`), { radioStationId, isFavorite });
    }

    beforeEach(() => {
        activeSource = 'tracks';
        searchText = '';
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

    function createComponent(): CollectionStreamingComponent {
        const searchServiceMock: IMock<SearchServiceBase> = Mock.ofType<SearchServiceBase>();
        searchServiceMock.setup((x) => x.delayedSearchText).returns(() => searchText);

        const component = new CollectionStreamingComponent(
            stationServiceMock.object,
            coordinatorMock.object,
            dialogServiceMock.object,
            Mock.ofType<TranslatorServiceBase>().object,
            searchServiceMock.object,
            Mock.ofType<SettingsBase>().object,
            Mock.ofType<Logger>().object,
        );
        component.ngOnInit();

        return component;
    }

    it('should show my stations when there are no favorites', () => {
        const component = createComponent();

        expect(component.selectedSource).toEqual('my-stations');
        expect(component.stations.length).toEqual(2);
    });

    it('should show favorites when there are any', () => {
        stations[1].isFavorite = 1;

        const component = createComponent();

        expect(component.selectedSource).toEqual('favorites');
        expect(component.stations).toEqual([stations[1]]);
    });

    it('should filter the stations on the search text', () => {
        searchText = 'bet';

        expect(createComponent().stations).toEqual([stations[1]]);
    });

    it('should play a station, and stop it when it is already playing', async () => {
        const component = createComponent();

        await component.togglePlaybackAsync(stations[0]);
        activeSource = 'radio';
        await component.togglePlaybackAsync(stations[0]);

        coordinatorMock.verify((x) => x.playStationAsync(stations[0]), Times.once());
        coordinatorMock.verify((x) => x.stopStation(), Times.once());
    });

    it('should not add a station when the dialog is cancelled', async () => {
        dialogServiceMock.setup((x) => x.showRadioStationDialogAsync(It.isAny(), '', '')).returns(() => Promise.resolve(undefined));

        await createComponent().addStationAsync();

        stationServiceMock.verify((x) => x.addStation(It.isAnyString(), It.isAnyString()), Times.never());
    });

    it('should close a station when it is removed', async () => {
        activeSource = 'radio';
        dialogServiceMock.setup((x) => x.showConfirmationDialogAsync(It.isAny(), It.isAny())).returns(() => Promise.resolve(true));

        await createComponent().removeStationAsync(stations[0]);

        coordinatorMock.verify((x) => x.closeStation(stations[0]), Times.once());
        stationServiceMock.verify((x) => x.removeStation(stations[0]), Times.once());
    });

    it('should save a browsed station when it is made a favorite', () => {
        const component = createComponent();
        const station = new RadioStation('Found', 'http://host/found');

        component.toggleFavorite(station);

        stationServiceMock.verify((x) => x.saveStation(station, true), Times.once());
    });
});
