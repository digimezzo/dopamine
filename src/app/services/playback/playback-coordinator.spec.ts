import { RadioStation } from '../../data/entities/radio-station';
import { Subject } from 'rxjs';
import { IMock, It, Mock, Times } from 'typemoq';
import { AudioOutputDeviceService } from '../audio-output-device/audio-output-device.service';
import { RadioPlaybackService } from '../radio/radio-playback.service';
import { MediaSessionService } from '../media-session/media-session.service';
import { RadioPlayerStatus } from './audio-player/radio-player';
import { PlaybackCoordinator } from './playback-coordinator';
import { PlaybackService } from './playback.service';

describe('PlaybackCoordinator', () => {
    const station = new RadioStation('Station', 'http://host/stream');

    let playbackServiceMock: IMock<PlaybackService>;
    let radioMock: IMock<RadioPlaybackService>;
    let playbackStarted: Subject<never>;
    let playbackResumed: Subject<void>;
    let volumeChanged: Subject<number>;
    let deviceRemoved: Subject<void>;
    let coordinator: PlaybackCoordinator;
    let mediaSessionMock: IMock<MediaSessionService>;
    let playEvent: Subject<void>;
    let nextTrackEvent: Subject<void>;
    let radioStatus: Subject<RadioPlayerStatus>;

    beforeEach(() => {
        playbackStarted = new Subject();
        playbackResumed = new Subject();
        volumeChanged = new Subject();
        deviceRemoved = new Subject();

        playbackServiceMock = Mock.ofType<PlaybackService>();
        playbackServiceMock.setup((x) => x.volume).returns(() => 0.4);
        playbackServiceMock.setup((x) => x.canPause).returns(() => true);
        playbackServiceMock.setup((x) => x.playbackStarted$).returns(() => playbackStarted);
        playbackServiceMock.setup((x) => x.playbackResumed$).returns(() => playbackResumed);
        playbackServiceMock.setup((x) => x.volumeChanged$).returns(() => volumeChanged);

        const deviceServiceMock: IMock<AudioOutputDeviceService> = Mock.ofType<AudioOutputDeviceService>();
        deviceServiceMock.setup((x) => x.usedDeviceRemoved$).returns(() => deviceRemoved);
        radioMock = Mock.ofType<RadioPlaybackService>();

        playEvent = new Subject();
        nextTrackEvent = new Subject();
        radioStatus = new Subject();
        mediaSessionMock = Mock.ofType<MediaSessionService>();
        mediaSessionMock.setup((x) => x.playEvent$).returns(() => playEvent);
        mediaSessionMock.setup((x) => x.pauseEvent$).returns(() => new Subject());
        mediaSessionMock.setup((x) => x.previousTrackEvent$).returns(() => new Subject());
        mediaSessionMock.setup((x) => x.nextTrackEvent$).returns(() => nextTrackEvent);
        radioMock.setup((x) => x.status$).returns(() => radioStatus);

        coordinator = new PlaybackCoordinator(
            playbackServiceMock.object,
            radioMock.object,
            mediaSessionMock.object,
            deviceServiceMock.object,
        );
    });

    it('should keep the radio volume in sync', () => {
        volumeChanged.next(0.7);

        radioMock.verify((x) => x.setVolume(0.4), Times.once());
        radioMock.verify((x) => x.setVolume(0.7), Times.once());
    });

    it('should pause the track when a station is played', async () => {
        await coordinator.playStationAsync(station);

        expect(coordinator.activeSource).toEqual('radio');
        playbackServiceMock.verify((x) => x.pause(), Times.once());
        radioMock.verify((x) => x.playAsync(station), Times.once());
    });

    it.each(['started', 'resumed'])('should stop the radio when a track is %s', async (event) => {
        await coordinator.playStationAsync(station);

        if (event === 'started') {
            playbackStarted.next(undefined as never);
        } else {
            playbackResumed.next();
        }

        expect(coordinator.activeSource).toEqual('tracks');
        radioMock.verify((x) => x.stop(), Times.once());
    });

    it('should not touch the radio when a track starts and radio is not active', () => {
        playbackResumed.next();

        radioMock.verify((x) => x.stop(), Times.never());
        radioMock.verify((x) => x.playAsync(It.isAny()), Times.never());
    });

    it('should stop the radio when the used output device is removed', () => {
        deviceRemoved.next();

        radioMock.verify((x) => x.stop(), Times.once());
    });

    it('should toggle tracks when tracks are active', async () => {
        await coordinator.togglePlaybackAsync();

        playbackServiceMock.verify((x) => x.togglePlaybackAsync(), Times.once());
    });

    it('should stop a playing station when toggled, and not touch the tracks', async () => {
        await coordinator.playStationAsync(station);
        radioMock.setup((x) => x.status).returns(() => 'playing');

        await coordinator.togglePlaybackAsync();

        radioMock.verify((x) => x.stop(), Times.once());
        playbackServiceMock.verify((x) => x.togglePlaybackAsync(), Times.never());
    });

    it('should play a stopped station again when toggled', async () => {
        radioMock.setup((x) => x.currentStation).returns(() => station);
        radioMock.setup((x) => x.status).returns(() => 'stopped');
        await coordinator.playStationAsync(station);

        await coordinator.togglePlaybackAsync();

        radioMock.verify((x) => x.playAsync(station), Times.exactly(2));
    });

    it('should go back to tracks when the current station is closed', async () => {
        radioMock.setup((x) => x.currentStation).returns(() => station);
        await coordinator.playStationAsync(station);

        coordinator.closeStation(station);

        expect(coordinator.activeSource).toEqual('tracks');
        radioMock.verify((x) => x.stop(), Times.once());
    });

    it('should send media keys to the tracks when tracks are active', () => {
        playEvent.next();
        nextTrackEvent.next();

        playbackServiceMock.verify((x) => x.togglePlaybackAsync(), Times.once());
        playbackServiceMock.verify((x) => x.playNextAsync(), Times.once());
    });

    it('should not start a track on next while radio is active', async () => {
        await coordinator.playStationAsync(station);

        nextTrackEvent.next();

        playbackServiceMock.verify((x) => x.playNextAsync(), Times.never());
    });

    it('should show the station in the media session', async () => {
        radioMock.setup((x) => x.currentStation).returns(() => station);
        await coordinator.playStationAsync(station);

        radioStatus.next('playing');
        radioStatus.next('stopped');

        mediaSessionMock.verify((x) => x.showStation('Station', true), Times.once());
        mediaSessionMock.verify((x) => x.showStation('Station', false), Times.once());
        mediaSessionMock.verify((x) => x.keepAlive(), Times.once());
    });
});
