import { AfterViewInit, ChangeDetectorRef, Component, OnDestroy, OnInit, ViewChild, ViewEncapsulation } from '@angular/core';
import { AppearanceServiceBase } from '../../../../services/appearance/appearance.service.base';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { CoverPlayerPlaybackQueueComponent } from './cover-player-playback-queue/cover-player-playback-queue.component';
import { CoverPlayerVolumeControlComponent } from './cover-player-volume-control/cover-player-volume-control.component';
import { NavigationServiceBase } from '../../../../services/navigation/navigation.service.base';
import { enterLeftToRight, enterRightToLeft } from '../../../animations/animations';
import { animate, state, style, transition, trigger } from '@angular/animations';
import { DocumentProxy } from '../../../../common/io/document-proxy';
import { AudioVisualizer } from '../../../../services/playback/audio-visualizer';
import { AudioVisualizerServiceBase } from '../../../../services/audio-visualizer/audio-visualizer.service.base';
import { ContextMenuOpener } from '../../context-menu-opener';
import { MatMenuTrigger } from '@angular/material/menu';
import { SettingsBase } from '../../../../common/settings/settings.base';
import { DesktopBase } from '../../../../common/io/desktop.base';
import { LyricsModel } from '../../../../services/lyrics/lyrics-model';
import { PlaybackService } from '../../../../services/playback/playback.service';
import { LyricsServiceBase } from '../../../../services/lyrics/lyrics.service.base';
import { PlaybackInformationService } from '../../../../services/playback-information/playback-information.service';
import { PlaybackInformation } from '../../../../services/playback-information/playback-information';
import { TrackModel } from '../../../../services/track/track-model';
import { StringUtils } from '../../../../common/utils/string-utils';
import { Logger } from '../../../../common/logger';
import { PromiseUtils } from '../../../../common/utils/promise-utils';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

@Component({
    selector: 'app-cover-player',
    host: { style: 'display: block' },
    templateUrl: './cover-player.component.html',
    styleUrls: ['./cover-player.component.scss'],
    encapsulation: ViewEncapsulation.None,
    animations: [
        enterLeftToRight,
        enterRightToLeft,
        trigger('controlsVisibility', [
            state(
                'visible',
                style({
                    opacity: 1,
                }),
            ),
            state(
                'hidden',
                style({
                    opacity: 0,
                }),
            ),
            transition('hidden => visible', animate('.25s')),
            transition('visible => hidden', animate('1s')),
        ]),
        trigger('songVisibility', [
            state(
                'visible',
                style({
                    opacity: 1,
                }),
            ),
            state(
                'hidden',
                style({
                    opacity: 0,
                }),
            ),
            transition('hidden => visible', animate('.25s')),
            transition('visible => hidden', animate('1s')),
        ]),
    ],
    standalone: false,
})
export class CoverPlayerComponent implements OnInit, AfterViewInit, OnDestroy {
    private timerId: number = 0;
    private destroy$: Subject<void> = new Subject<void>();
    private isDestroyed: boolean = false;
    private lyricsRequestId: number = 0;
    private readonly onPointerActivity = (): void => {
        this.resetTimer();
    };

    public constructor(
        public appearanceService: AppearanceServiceBase,
        public contextMenuOpener: ContextMenuOpener,
        public settings: SettingsBase,
        private navigationService: NavigationServiceBase,
        private _bottomSheet: MatBottomSheet,
        public audioVisualizerService: AudioVisualizerServiceBase,
        private audioVisualizer: AudioVisualizer,
        private documentProxy: DocumentProxy,
        private desktop: DesktopBase,
        private playbackService: PlaybackService,
        private playbackInformationService: PlaybackInformationService,
        private lyricsService: LyricsServiceBase,
        private logger: Logger,
        private cd: ChangeDetectorRef,
    ) {}

    @ViewChild('coverPlayerContextMenuAnchor', { read: MatMenuTrigger, static: false })
    public coverPlayerContextMenu: MatMenuTrigger;

    public controlsVisibility: string = 'visible';

    public songVisibility: string = 'visible';

    public playbackQueueIsVisible: boolean = false;

    public currentLyrics: LyricsModel | undefined;
    public showLyrics: boolean = false;

    public get hasLyrics(): boolean {
        return this.currentLyrics != undefined && !StringUtils.isNullOrWhiteSpace(this.currentLyrics.plainText);
    }

    public get hasRichLyrics(): boolean {
        return (
            this.currentLyrics != null &&
            this.currentLyrics.textLines != undefined &&
            this.currentLyrics.textLines.length > 0 &&
            this.currentLyrics.startTimeStamps != undefined &&
            this.currentLyrics.startTimeStamps.length === this.currentLyrics.textLines.length
        );
    }

    public get showSyncedLyrics(): boolean {
        return this.hasRichLyrics && !this.settings.showFullLyrics;
    }

    public get isLyricsActive(): boolean {
        return this.showLyrics && this.hasLyrics;
    }

    public ngOnInit(): void {
        this.desktop.setWindowAlwaysOnTop(this.settings.miniPlayerAlwaysOnTop);
        this.showLyrics = this.settings.miniPlayerShowLyrics;

        document.addEventListener('mousemove', this.onPointerActivity);
        document.addEventListener('mousedown', this.onPointerActivity);

        this.resetTimer();

        PromiseUtils.noAwait(this.loadLyricsForCurrentTrackAsync());

        this.playbackInformationService.playingNextTrack$.pipe(takeUntil(this.destroy$)).subscribe((info: PlaybackInformation) => {
            PromiseUtils.noAwait(this.loadLyricsForCurrentTrackAsync(info?.track));
        });

        this.playbackInformationService.playingPreviousTrack$.pipe(takeUntil(this.destroy$)).subscribe((info: PlaybackInformation) => {
            PromiseUtils.noAwait(this.loadLyricsForCurrentTrackAsync(info?.track));
        });

        this.playbackInformationService.playingNoTrack$.pipe(takeUntil(this.destroy$)).subscribe(() => {
            this.lyricsRequestId++;
            this.currentLyrics = undefined;
            this.detectChangesSafely();
        });
    }

    public ngAfterViewInit(): void {
        this.setAudioVisualizer();
    }

    public ngOnDestroy(): void {
        this.isDestroyed = true;
        clearTimeout(this.timerId);
        document.removeEventListener('mousemove', this.onPointerActivity);
        document.removeEventListener('mousedown', this.onPointerActivity);
        this.destroy$.next();
        this.destroy$.complete();
    }

    public async loadLyricsForCurrentTrackAsync(track?: TrackModel): Promise<void> {
        const requestId: number = ++this.lyricsRequestId;
        let targetTrack: TrackModel | undefined = track ?? this.playbackService.currentTrack;

        if (targetTrack == undefined) {
            const currentInfo: PlaybackInformation | undefined = await this.playbackInformationService.getCurrentPlaybackInformationAsync();

            if (this.isDestroyed || requestId !== this.lyricsRequestId) {
                return;
            }

            targetTrack = currentInfo?.track;
        }

        if (targetTrack == undefined) {
            this.currentLyrics = undefined;
            this.detectChangesSafely();
            return;
        }

        if (this.currentLyrics?.track?.path !== targetTrack.path) {
            this.currentLyrics = undefined;
            this.detectChangesSafely();
        }

        try {
            const lyrics: LyricsModel = await this.lyricsService.getLyricsAsync(targetTrack);

            if (this.isDestroyed || requestId !== this.lyricsRequestId) {
                return;
            }

            this.currentLyrics = lyrics;
        } catch (e: unknown) {
            if (this.isDestroyed || requestId !== this.lyricsRequestId) {
                return;
            }

            this.logger.error(e, 'Could not load lyrics for mini player', 'CoverPlayerComponent', 'loadLyricsForCurrentTrackAsync');
            this.currentLyrics = undefined;
        }

        this.detectChangesSafely();
    }

    public onCoverPaneClick(event: MouseEvent): void {
        if (event.button !== 0) {
            return;
        }

        const selection: Selection | null = typeof window !== 'undefined' ? window.getSelection() : null;
        if (selection != undefined && selection.toString().length > 0) {
            return;
        }

        const target = event.target as HTMLElement | null;
        if (target != undefined && target.scrollHeight > target.clientHeight && event.offsetX >= target.clientWidth) {
            return;
        }

        if (this.hasLyrics) {
            this.showLyrics = !this.showLyrics;
            this.settings.miniPlayerShowLyrics = this.showLyrics;
            this.detectChangesSafely();
        }
    }

    public onShowCoverArt(): void {
        this.showLyrics = false;
        this.settings.miniPlayerShowLyrics = false;
        this.detectChangesSafely();
    }

    public onShowLyrics(): void {
        if (this.hasLyrics) {
            this.showLyrics = true;
            this.settings.miniPlayerShowLyrics = true;
            this.detectChangesSafely();
        }
    }

    public toggleFullLyrics(): void {
        this.settings.showFullLyrics = !this.settings.showFullLyrics;
        this.detectChangesSafely();
    }

    public setLyricsBackgroundType(type: string): void {
        this.settings.miniPlayerLyricsBackgroundType = type;
        this.detectChangesSafely();
    }

    public setLyricsAlignment(alignment: string): void {
        this.settings.miniPlayerLyricsAlignment = alignment;
        this.detectChangesSafely();
    }

    public onBlurAmountChange(event: Event): void {
        const input = event.target as HTMLInputElement | null;

        if (input != undefined) {
            this.settings.miniPlayerLyricsBlurAmount = Number(input.value);
            this.detectChangesSafely();
        }
    }

    private detectChangesSafely(): void {
        if (!this.isDestroyed) {
            this.cd.detectChanges();
        }
    }

    private setAudioVisualizer(): void {
        const canvas: HTMLCanvasElement = this.documentProxy.getCanvasById('coverPlayerAudioVisualizer');
        this.audioVisualizer.connectCanvas(canvas);
    }

    private resetTimer(): void {
        clearTimeout(this.timerId);

        this.controlsVisibility = 'visible';
        this.songVisibility = 'visible';

        this.timerId = window.setTimeout(() => {
            this.controlsVisibility = 'hidden';
            if (!this.settings.miniPlayerAlwaysShowSong) {
                this.songVisibility = 'hidden';
            }
        }, 5000);
    }

    public openPlaybackQueue(): void {
        const ref = this._bottomSheet.open(CoverPlayerPlaybackQueueComponent);
        this.navigationService.refreshPlaybackQueueList();
        this.playbackQueueIsVisible = true;
        ref.backdropClick().subscribe(() => {
            this.playbackQueueIsVisible = false;
        });
    }

    public openVolumeControl(): void {
        this._bottomSheet.open(CoverPlayerVolumeControlComponent);
    }

    public onCoverPlayerContextMenu(event: MouseEvent): void {
        this.contextMenuOpener.open(this.coverPlayerContextMenu, event, undefined);
    }

    public onAlwaysOnTop(): void {
        this.settings.miniPlayerAlwaysOnTop = !this.settings.miniPlayerAlwaysOnTop;
        this.desktop.setWindowAlwaysOnTop(this.settings.miniPlayerAlwaysOnTop);
    }

    public onLockPosition(): void {
        this.settings.miniPlayerLockPosition = !this.settings.miniPlayerLockPosition;
    }

    public onAlwaysShowSong(): void {
        this.settings.miniPlayerAlwaysShowSong = !this.settings.miniPlayerAlwaysShowSong;
    }
}
