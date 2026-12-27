import { SettingsMock } from '../../testing/settings-mock';
import { PlaybackQueueDockService } from './playback-queue-dock.service';

describe('PlaybackQueueDockService', () => {
    function createSut(isPinned: boolean): { sut: PlaybackQueueDockService; settings: SettingsMock } {
        const settings: SettingsMock = new SettingsMock();
        settings.pinPlaybackQueue = isPinned;

        return { sut: new PlaybackQueueDockService(settings), settings };
    }

    it('should not show a docked queue when the queue is not pinned', () => {
        expect(createSut(false).sut.isQueueShown).toBeFalsy();
    });

    it('should show the queue when it is pinned', () => {
        expect(createSut(true).sut.isQueueShown).toBeTruthy();
    });

    it('should remember the pinned state and show the queue on pinning', () => {
        const { sut, settings } = createSut(false);
        sut.hideQueue();
        sut.pin();

        expect(settings.pinPlaybackQueue).toBeTruthy();
        expect(sut.isQueueShown).toBeTruthy();
    });

    it('should forget the pinned state on unpinning', () => {
        const { sut, settings } = createSut(true);
        sut.unpin();

        expect(settings.pinPlaybackQueue).toBeFalsy();
        expect(sut.isQueueShown).toBeFalsy();
    });

    it('should toggle the queue', () => {
        const { sut } = createSut(true);
        sut.toggleQueue();

        expect(sut.isQueueShown).toBeFalsy();

        sut.toggleQueue();

        expect(sut.isQueueShown).toBeTruthy();
    });
});
