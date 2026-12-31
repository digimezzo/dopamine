import { IMock, Mock } from 'typemoq';
import { RadioStation } from '../../../../data/entities/radio-station';
import { PlaybackCoordinator } from '../../../../services/playback/playback-coordinator';
import { RadioTitle } from '../../../../services/radio/radio-title';
import { NowPlayingVisualizationComponent } from './now-playing-visualization.component';

describe('NowPlayingVisualizationComponent', () => {
    let coordinatorMock: IMock<PlaybackCoordinator>;
    let component: NowPlayingVisualizationComponent;

    beforeEach(() => {
        // Not available in the test environment
        global.Path2D = class {} as typeof Path2D;
        coordinatorMock = Mock.ofType<PlaybackCoordinator>();
        component = new NowPlayingVisualizationComponent(
            undefined as never,
            coordinatorMock.object,
            undefined as never,
            undefined as never,
            undefined as never,
            undefined as never,
            undefined as never,
        );
    });

    it('should show the song of the station', () => {
        coordinatorMock.setup((x) => x.radioStation).returns(() => new RadioStation('Station', 'http://host/stream'));
        coordinatorMock.setup((x) => x.radioTitle).returns(() => new RadioTitle('Artist - Song'));

        expect(component.title).toEqual('Song');
        expect(component.artists).toEqual('Artist · Station');
    });

    it('should show the station when it sends no song title', () => {
        coordinatorMock.setup((x) => x.radioStation).returns(() => new RadioStation('Station', 'http://host/stream'));
        coordinatorMock.setup((x) => x.radioTitle).returns(() => undefined);

        expect(component.title).toEqual('Station');
        expect(component.artists).toEqual('');
    });
});
