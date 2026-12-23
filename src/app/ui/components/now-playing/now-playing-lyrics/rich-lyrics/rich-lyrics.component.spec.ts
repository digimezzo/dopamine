import { ChangeDetectorRef, SimpleChange } from '@angular/core';
import { Subject } from 'rxjs';
import { IMock, Mock, Times } from 'typemoq';
import { RichLyricsComponent } from './rich-lyrics.component';
import { PlaybackService } from '../../../../../services/playback/playback.service';
import { PlaybackProgress } from '../../../../../services/playback/playback-progress';
import { SettingsMock } from '../../../../../testing/settings-mock';
import { ContextMenuOpener } from '../../../context-menu-opener';
import { LyricsModel } from '../../../../../services/lyrics/lyrics-model';
import { LyricsSourceType } from '../../../../../common/api/lyrics/lyrics-source-type';

describe('RichLyricsComponent', () => {
    let playbackServiceMock: IMock<PlaybackService>;
    let changeDetector: { detectChanges: jest.Mock };
    let settingsMock: SettingsMock;
    let contextMenuOpenerMock: IMock<ContextMenuOpener>;
    let playbackSkipped$: Subject<void>;
    let playbackStarted$: Subject<any>;
    let progressChanged$: Subject<PlaybackProgress>;

    beforeEach(() => {
        jest.useFakeTimers();
        playbackServiceMock = Mock.ofType<PlaybackService>();
        changeDetector = { detectChanges: jest.fn() };
        settingsMock = new SettingsMock();
        settingsMock.richLyricsFontSize = 2;
        contextMenuOpenerMock = Mock.ofType<ContextMenuOpener>();

        playbackSkipped$ = new Subject<void>();
        playbackStarted$ = new Subject<any>();
        progressChanged$ = new Subject<PlaybackProgress>();

        playbackServiceMock.setup((x) => x.playbackSkipped$).returns(() => playbackSkipped$.asObservable());
        playbackServiceMock.setup((x) => x.playbackStarted$).returns(() => playbackStarted$.asObservable());
        playbackServiceMock.setup((x) => x.progressChanged$).returns(() => progressChanged$.asObservable());
        playbackServiceMock.setup((x) => x.getCurrentProgress()).returns(() => new PlaybackProgress(6, 120));
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    function createComponent(): RichLyricsComponent {
        return new RichLyricsComponent(
            playbackServiceMock.object,
            changeDetector as unknown as ChangeDetectorRef,
            settingsMock,
            contextMenuOpenerMock.object,
        );
    }

    it('should update lyricsLines and active index when lyrics input changes', () => {
        const component = createComponent();
        const lyrics = LyricsModel.timed(undefined, '', LyricsSourceType.lrc, 'Line 1\nLine 2', ['Line 1', 'Line 2'], [0, 5]);
        component.lyrics = lyrics;

        component.ngOnChanges({ lyrics: new SimpleChange(undefined, lyrics, true) });

        expect(component.lyricsLines).toEqual(['Line 1', 'Line 2']);
        expect(component.currentIndex).toEqual(1);

        component.ngOnDestroy();
    });

    it('should resume before seeking when clicked while playback is stopped', async () => {
        const callOrder: string[] = [];
        playbackServiceMock.setup((x) => x.canResume).returns(() => true);
        playbackServiceMock.setup((x) => x.isPlaying).returns(() => false);
        playbackServiceMock
            .setup((x) => x.resumeAsync())
            .returns(() => {
                callOrder.push('resume');
                return Promise.resolve();
            });
        playbackServiceMock
            .setup((x) => x.skipToSecondsAsync(10.05))
            .returns(() => {
                callOrder.push('skip');
                return Promise.resolve();
            });

        const component = createComponent();
        component.lyrics = LyricsModel.timed(undefined, '', LyricsSourceType.lrc, 'Line 1\nLine 2', ['Line 1', 'Line 2'], [2, 10]);

        await component.onLineClick(1);

        expect(component.currentIndex).toEqual(1);
        expect(callOrder).toEqual(['resume', 'skip']);
        playbackServiceMock.verify((x) => x.skipToSecondsAsync(10.05), Times.once());
        playbackServiceMock.verify((x) => x.resumeAsync(), Times.once());

        component.ngOnDestroy();
    });

    it('should seek before resuming when clicked while playback is paused', async () => {
        const callOrder: string[] = [];
        playbackServiceMock.setup((x) => x.canResume).returns(() => true);
        playbackServiceMock.setup((x) => x.isPlaying).returns(() => true);
        playbackServiceMock
            .setup((x) => x.skipToSecondsAsync(10.05))
            .returns(() => {
                callOrder.push('skip');
                return Promise.resolve();
            });
        playbackServiceMock
            .setup((x) => x.resumeAsync())
            .returns(() => {
                callOrder.push('resume');
                return Promise.resolve();
            });

        const component = createComponent();
        component.lyrics = LyricsModel.timed(undefined, '', LyricsSourceType.lrc, 'Line 1\nLine 2', ['Line 1', 'Line 2'], [2, 10]);

        await component.onLineClick(1);

        expect(callOrder).toEqual(['skip', 'resume']);
        component.ngOnDestroy();
    });

    it('should respect richLyricsLineCount window and minFontSizePx and default alignment to center', () => {
        settingsMock.miniPlayerLyricsAlignment = 'left';
        settingsMock.richLyricsFontSize = 1;
        settingsMock.richLyricsLineCount = 1;

        const component = createComponent();
        component.currentIndex = 2;
        component.minFontSizePx = 15;

        expect(component.currentAlignment).toEqual('center');
        expect(component.resolvedFontSize).toEqual('max(15px, 1.5vmin)');
        expect(component.isOutsideLineCountWindow(0)).toBe(true);
        expect(component.isOutsideLineCountWindow(1)).toBe(false);
        expect(component.isOutsideLineCountWindow(3)).toBe(false);
        expect(component.isOutsideLineCountWindow(4)).toBe(true);

        component.isUserScrolling = true;
        expect(component.isOutsideLineCountWindow(0)).toBe(false);

        component.ngOnDestroy();
    });

    it('should consider lines without text as empty', () => {
        const component = createComponent();

        expect(component.isEmptyLine('')).toBe(true);
        expect(component.isEmptyLine('   ')).toBe(true);
        expect(component.isEmptyLine('Line 1')).toBe(false);

        component.ngOnDestroy();
    });

    it('should pause auto-scrolling during user interaction and resume after timeout', () => {
        const component = createComponent();

        component.onUserInteraction();
        expect(component.isUserScrolling).toBe(true);

        jest.advanceTimersByTime(3500);
        expect(component.isUserScrolling).toBe(false);

        component.ngOnDestroy();
    });
});
