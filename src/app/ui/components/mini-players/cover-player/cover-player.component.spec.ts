import { ChangeDetectorRef } from '@angular/core';
import { of } from 'rxjs';
import { IMock, Mock } from 'typemoq';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { CoverPlayerComponent } from './cover-player.component';
import { AppearanceServiceBase } from '../../../../services/appearance/appearance.service.base';
import { NavigationServiceBase } from '../../../../services/navigation/navigation.service.base';
import { AudioVisualizer } from '../../../../services/playback/audio-visualizer';
import { AudioVisualizerServiceBase } from '../../../../services/audio-visualizer/audio-visualizer.service.base';
import { DocumentProxy } from '../../../../common/io/document-proxy';
import { ContextMenuOpener } from '../../context-menu-opener';
import { DesktopBase } from '../../../../common/io/desktop.base';
import { PlaybackService } from '../../../../services/playback/playback.service';
import { PlaybackInformationService } from '../../../../services/playback-information/playback-information.service';
import { LyricsServiceBase } from '../../../../services/lyrics/lyrics.service.base';
import { Logger } from '../../../../common/logger';
import { SettingsMock } from '../../../../testing/settings-mock';
import { LyricsModel } from '../../../../services/lyrics/lyrics-model';
import { LyricsSourceType } from '../../../../common/api/lyrics/lyrics-source-type';

describe('CoverPlayerComponent', () => {
    let appearanceServiceMock: IMock<AppearanceServiceBase>;
    let contextMenuOpenerMock: IMock<ContextMenuOpener>;
    let settingsMock: SettingsMock;
    let navigationServiceMock: IMock<NavigationServiceBase>;
    let matBottomSheetMock: IMock<MatBottomSheet>;
    let audioVisualizerMock: IMock<AudioVisualizer>;
    let audioVisualizerServiceMock: IMock<AudioVisualizerServiceBase>;
    let documentProxyMock: IMock<DocumentProxy>;
    let desktopMock: IMock<DesktopBase>;
    let playbackServiceMock: IMock<PlaybackService>;
    let playbackInformationServiceMock: IMock<PlaybackInformationService>;
    let lyricsServiceMock: IMock<LyricsServiceBase>;
    let loggerMock: IMock<Logger>;
    let changeDetectorRefMock: IMock<ChangeDetectorRef>;

    let component: CoverPlayerComponent;

    beforeEach(() => {
        appearanceServiceMock = Mock.ofType<AppearanceServiceBase>();
        contextMenuOpenerMock = Mock.ofType<ContextMenuOpener>();
        settingsMock = new SettingsMock();
        navigationServiceMock = Mock.ofType<NavigationServiceBase>();
        matBottomSheetMock = Mock.ofType<MatBottomSheet>();
        audioVisualizerMock = Mock.ofType<AudioVisualizer>();
        audioVisualizerServiceMock = Mock.ofType<AudioVisualizerServiceBase>();
        documentProxyMock = Mock.ofType<DocumentProxy>();
        desktopMock = Mock.ofType<DesktopBase>();
        playbackServiceMock = Mock.ofType<PlaybackService>();
        playbackInformationServiceMock = Mock.ofType<PlaybackInformationService>();
        lyricsServiceMock = Mock.ofType<LyricsServiceBase>();
        loggerMock = Mock.ofType<Logger>();
        changeDetectorRefMock = Mock.ofType<ChangeDetectorRef>();

        playbackInformationServiceMock.setup((x) => x.playingNextTrack$).returns(() => of());
        playbackInformationServiceMock.setup((x) => x.playingPreviousTrack$).returns(() => of());
        playbackInformationServiceMock.setup((x) => x.playingNoTrack$).returns(() => of());

        component = new CoverPlayerComponent(
            appearanceServiceMock.object,
            contextMenuOpenerMock.object,
            settingsMock,
            navigationServiceMock.object,
            matBottomSheetMock.object,
            audioVisualizerServiceMock.object,
            audioVisualizerMock.object,
            documentProxyMock.object,
            desktopMock.object,
            playbackServiceMock.object,
            playbackInformationServiceMock.object,
            lyricsServiceMock.object,
            loggerMock.object,
            changeDetectorRefMock.object,
        );
    });

    describe('constructor', () => {
        it('should create', () => {
            // Assert
            expect(component).toBeDefined();
        });
    });

    describe('lyrics overlay controls', () => {
        it('should toggle lyrics visibility on left click when lyrics exist', () => {
            component.currentLyrics = LyricsModel.plain(undefined, '', LyricsSourceType.embedded, 'Hello world');

            component.onCoverPaneClick({ button: 0 } as MouseEvent);
            expect(component.showLyrics).toBe(true);
            expect(settingsMock.miniPlayerShowLyrics).toBe(true);

            component.onCoverPaneClick({ button: 0 } as MouseEvent);
            expect(component.showLyrics).toBe(false);
            expect(settingsMock.miniPlayerShowLyrics).toBe(false);
        });

        it('should update lyrics background, alignment, blur, and full-lyrics settings', () => {
            component.setLyricsBackgroundType('coverless');
            expect(settingsMock.miniPlayerLyricsBackgroundType).toBe('coverless');

            component.setLyricsAlignment('left');
            expect(settingsMock.miniPlayerLyricsAlignment).toBe('left');

            component.onBlurAmountChange({ target: { value: '75' } } as unknown as Event);
            expect(settingsMock.miniPlayerLyricsBlurAmount).toBe(75);

            settingsMock.showFullLyrics = false;
            component.toggleFullLyrics();
            expect(settingsMock.showFullLyrics).toBe(true);
        });

        it('should not toggle lyrics when clicking on a vertical scrollbar', () => {
            component.currentLyrics = LyricsModel.plain(undefined, '', LyricsSourceType.embedded, 'Hello world');
            component.showLyrics = true;

            component.onCoverPaneClick({
                button: 0,
                offsetX: 345,
                target: { scrollHeight: 500, clientHeight: 300, clientWidth: 340 },
            } as unknown as MouseEvent);

            expect(component.showLyrics).toBe(true);
        });

        it('should ignore stale lyrics responses when tracks change rapidly', async () => {
            let resolveFirst!: (value: LyricsModel) => void;
            const firstPromise = new Promise<LyricsModel>((resolve) => {
                resolveFirst = resolve;
            });

            const track1 = { path: 'track1.mp3' } as any;
            const track2 = { path: 'track2.mp3' } as any;
            const lyrics1 = LyricsModel.plain(track1, '', LyricsSourceType.online, 'Track 1 lyrics');
            const lyrics2 = LyricsModel.plain(track2, '', LyricsSourceType.embedded, 'Track 2 lyrics');

            lyricsServiceMock.setup((x) => x.getLyricsAsync(track1)).returns(() => firstPromise);
            lyricsServiceMock.setup((x) => x.getLyricsAsync(track2)).returns(() => Promise.resolve(lyrics2));

            const load1 = component.loadLyricsForCurrentTrackAsync(track1);
            const load2 = component.loadLyricsForCurrentTrackAsync(track2);

            await load2;
            expect(component.currentLyrics).toBe(lyrics2);

            resolveFirst(lyrics1);
            await load1;
            expect(component.currentLyrics).toBe(lyrics2);
        });
    });
});
