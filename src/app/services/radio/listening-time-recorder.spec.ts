import { IMock, It, Mock, Times } from 'typemoq';
import { Logger } from '../../common/logger';
import { ListeningTimeRecorder } from './listening-time-recorder';
import { RadioStationService } from './radio-station.service';

describe('ListeningTimeRecorder', () => {
    let stationsMock: IMock<RadioStationService>;
    let recorder: ListeningTimeRecorder;

    beforeEach(() => {
        jest.useFakeTimers();
        stationsMock = Mock.ofType<RadioStationService>();
        recorder = new ListeningTimeRecorder(stationsMock.object, Mock.ofType<Logger>().object);
    });

    afterEach(() => {
        recorder.stop();
        jest.useRealTimers();
    });

    it('should save every minute while playing', () => {
        recorder.start(1);
        jest.advanceTimersByTime(120000);

        stationsMock.verify((x) => x.addSecondsPlayed(1, 60), Times.exactly(2));
    });

    it('should save the rest when stopped', () => {
        recorder.start(1);
        jest.advanceTimersByTime(12000);
        recorder.stop();

        stationsMock.verify((x) => x.addSecondsPlayed(1, 12), Times.once());
    });

    it('should not count the time during which the computer slept', () => {
        recorder.start(1);
        jest.setSystemTime(Date.now() + 8 * 60 * 60 * 1000);
        recorder.stop();

        stationsMock.verify((x) => x.addSecondsPlayed(It.isAny(), It.isAny()), Times.never());
    });
});
