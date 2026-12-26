import { ScrollPositionService } from './scroll-position.service';
import { SettingsMock } from '../../testing/settings-mock';

describe('ScrollPositionService', () => {
    let settings: any;
    const searchService: any = { delayedSearchText: '' };
    const logger: any = { error: jest.fn() };

    function createService(): ScrollPositionService {
        return new ScrollPositionService(searchService, settings, logger);
    }

    beforeEach(() => {
        jest.useFakeTimers();
        settings = new SettingsMock();
        settings.rememberScrollPosition = true;
        settings.rememberScrollPositionAfterRestart = true;
    });

    afterEach(() => jest.useRealTimers());

    it('should restore saved positions after a restart', () => {
        createService().setScrollPosition('albums', 120);
        jest.runAllTimers();

        expect(createService().getScrollPosition('albums')).toEqual(120);
    });

    it('should save a pending position when the window closes', () => {
        createService().setScrollPosition('albums', 120);
        window.dispatchEvent(new Event('beforeunload'));

        expect(JSON.parse(settings.scrollPositions).albums).toEqual(120);
    });

    it('should not restore positions if the option is disabled', () => {
        settings.scrollPositions = '{"albums":120}';
        settings.rememberScrollPositionAfterRestart = false;

        expect(createService().getScrollPosition('albums')).toEqual(0);
    });

    it('should ignore invalid stored data', () => {
        settings.scrollPositions = 'not json';

        expect(createService().getScrollPosition('albums')).toEqual(0);
        expect(logger.error).toHaveBeenCalled();
    });
});
