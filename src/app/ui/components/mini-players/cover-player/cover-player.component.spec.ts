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

        it('should update lyrics background, alignment, and blur settings', () => {
            component.setLyricsBackgroundType('coverless');
            expect(settingsMock.miniPlayerLyricsBackgroundType).toBe('coverless');

            component.setLyricsAlignment('left');
            expect(settingsMock.miniPlayerLyricsAlignment).toBe('left');

            component.onBlurAmountChange({ target: { value: '75' } } as unknown as Event);
            expect(settingsMock.miniPlayerLyricsBlurAmount).toBe(75);
        });
    });
});
