import {
    ChangeDetectorRef,
    Component,
    ElementRef,
    Input,
    OnChanges,
    OnDestroy,
    SimpleChanges,
    ViewChild,
    ViewEncapsulation,
} from '@angular/core';
import { MatMenuTrigger } from '@angular/material/menu';
import { LyricsModel } from '../../../../../services/lyrics/lyrics-model';
import { PlaybackService } from '../../../../../services/playback/playback.service';
import { SettingsBase } from '../../../../../common/settings/settings.base';
import { ContextMenuOpener } from '../../../context-menu-opener';
import { RichLyricsCalculator } from './rich-lyrics-calculator';
import { Subscription } from 'rxjs';
import { StringUtils } from '../../../../../common/utils/string-utils';

@Component({
    selector: 'app-rich-lyrics',
    host: { style: 'display: block; width: 100%; height: 100%; min-height: 0; flex: 1;' },
    templateUrl: './rich-lyrics.component.html',
    styleUrls: ['./rich-lyrics.component.scss'],
    providers: [ContextMenuOpener],
    encapsulation: ViewEncapsulation.None,
    standalone: false,
})
export class RichLyricsComponent implements OnChanges, OnDestroy {
    @Input() public lyrics!: LyricsModel;
    @Input() public alignment: string = '';
    @Input() public forceWhiteText: boolean = false;
    @Input() public minFontSizePx: number = 0;

    @ViewChild('lyricsContainer') public lyricsContainer: ElementRef<HTMLElement> | undefined;
    @ViewChild('lyricContextMenuAnchor', { read: MatMenuTrigger, static: false }) public lyricContextMenu!: MatMenuTrigger;

    public currentIndex: number = -1;
    public lyricsLines: string[] = [];
    public isUserScrolling: boolean = false;
    public selectedContextMenuIndex: number = -1;
    public selectedContextMenuText: string = '';

    private userScrollTimeout: ReturnType<typeof setTimeout> | undefined;
    private seekDebounceTimer: ReturnType<typeof setTimeout> | undefined;
    private scrollTimeout: ReturnType<typeof setTimeout> | undefined;
    private isSeeking: boolean = false;
    private isDestroyed: boolean = false;
    private previousLyricIndex: number = -2;
    private calculator: RichLyricsCalculator = new RichLyricsCalculator();
    private lyricInterval: ReturnType<typeof setInterval> | undefined;
    private percentInterval: ReturnType<typeof setInterval> | undefined;
    private subscription: Subscription = new Subscription();

    public constructor(
        private playbackService: PlaybackService,
        private cd: ChangeDetectorRef,
        private settings: SettingsBase,
        public contextMenuOpener: ContextMenuOpener,
    ) {}

    public get currentAlignment(): string {
        if (this.alignment !== '') {
            return this.alignment;
        }

        return 'center';
    }

    public get lyricFontSize(): number {
        return this.settings.richLyricsFontSize > 0 ? this.settings.richLyricsFontSize : 2;
    }

    public get percentage(): string {
        return String(this.calculator.percentage);
    }

    public get hasEndTimes(): boolean {
        return this.lyrics?.endTimeStamps != undefined && this.lyrics.endTimeStamps.length > 0;
    }

    public get fontSizeInVmin(): string {
        return `${Math.round(this.lyricFontSize * 1.5 * 100) / 100}vmin`;
    }

    public get resolvedFontSize(): string {
        if (this.minFontSizePx > 0) {
            return `max(${this.minFontSizePx}px, ${this.fontSizeInVmin})`;
        }

        return this.fontSizeInVmin;
    }

    public isEmptyLine(line: string): boolean {
        return StringUtils.isNullOrWhiteSpace(line);
    }

    public isOutsideLineCountWindow(index: number): boolean {
        if (this.isUserScrolling || this.currentIndex < 0) {
            return false;
        }

        const radius: number = this.settings.richLyricsLineCount > 0 ? this.settings.richLyricsLineCount : 2;
        return Math.abs(index - this.currentIndex) > radius;
    }

    public ngOnChanges(changes: SimpleChanges): void {
        if (changes['lyrics'] != undefined) {
            this.stopTimers();
            this.subscription.unsubscribe();
            this.subscription = new Subscription();
            this.calculator.reset();
            this.currentIndex = -1;
            this.previousLyricIndex = -2;
            this.isSeeking = false;
            this.lyricsLines = this.lyrics?.textLines ?? [];
            this.startTimers();
            this.updateLyricProgress(true);
        }
    }

    public ngOnDestroy(): void {
        this.isDestroyed = true;
        this.stopTimers();
        this.clearTimeouts();
        this.subscription.unsubscribe();
    }

    public async onLineClick(index: number, event?: MouseEvent): Promise<void> {
        if (event) {
            event.stopPropagation();
        }

        if (this.lyrics?.startTimeStamps == undefined || index < 0 || index >= this.lyrics.startTimeStamps.length) {
            return;
        }

        const timestamp = this.lyrics.startTimeStamps[index];
        this.currentIndex = index;
        this.previousLyricIndex = index;
        this.isSeeking = true;
        this.isUserScrolling = false;

        if (this.userScrollTimeout != undefined) {
            clearTimeout(this.userScrollTimeout);
            this.userScrollTimeout = undefined;
        }

        if (this.seekDebounceTimer != undefined) {
            clearTimeout(this.seekDebounceTimer);
        }

        this.scrollToCurrentLyric(true);
        this.detectChangesSafely();

        try {
            const wasStopped: boolean = !this.playbackService.isPlaying;

            // When stopped, start playback first so stopAndPlayAsync does not reset the seeked position back to 0:00
            if (wasStopped) {
                await this.playbackService.resumeAsync();
            }

            // Seek slightly inside the line (+0.05s) to guarantee audio decoder starts cleanly within this timestamp
            await this.playbackService.skipToSecondsAsync(timestamp + 0.05);

            // When paused (already playing), resume immediately from the seeked timestamp
            if (!wasStopped && this.playbackService.canResume) {
                await this.playbackService.resumeAsync();
            }
        } catch {
            // Ignore seek errors
        } finally {
            if (!this.isDestroyed) {
                this.seekDebounceTimer = setTimeout(() => {
                    this.isSeeking = false;
                }, 700);
            }
        }

        this.detectChangesSafely();
    }

    public onLineContextMenu(event: MouseEvent, index: number, text: string): void {
        event.preventDefault();
        event.stopPropagation();
        this.selectedContextMenuIndex = index;
        this.selectedContextMenuText = text;
        this.contextMenuOpener.open(this.lyricContextMenu, event, undefined);
    }

    public async onPlayHere(): Promise<void> {
        if (this.selectedContextMenuIndex >= 0) {
            await this.onLineClick(this.selectedContextMenuIndex);
        }
    }

    public onCopyLine(): void {
        if (this.selectedContextMenuText !== '') {
            this.copyTextToClipboard(this.selectedContextMenuText);
        }
    }

    public onCopyAllLyrics(): void {
        if (this.lyrics?.plainText != undefined && this.lyrics.plainText !== '') {
            this.copyTextToClipboard(this.lyrics.plainText);
        }
    }

    public onUserInteraction(): void {
        this.isUserScrolling = true;

        if (this.userScrollTimeout != undefined) {
            clearTimeout(this.userScrollTimeout);
        }

        this.userScrollTimeout = setTimeout(() => {
            this.isUserScrolling = false;
            this.scrollToCurrentLyric();
            this.detectChangesSafely();
        }, 3500);
    }

    private startTimers(): void {
        this.subscription.add(
            this.playbackService.playbackSkipped$.subscribe(() => {
                if (!this.isSeeking) {
                    this.updateLyricProgress(true);
                }
            }),
        );

        this.subscription.add(
            this.playbackService.playbackStarted$.subscribe(() => {
                if (!this.isSeeking) {
                    this.updateLyricProgress(true);
                }
            }),
        );

        this.subscription.add(
            this.playbackService.progressChanged$.subscribe(() => {
                this.updateLyricProgress();
            }),
        );

        this.lyricInterval = setInterval(() => {
            if (this.playbackService.isPlaying === false || this.playbackService.canResume === true) {
                return;
            }

            this.updateLyricProgress();
        }, 150);

        if (this.hasEndTimes) {
            this.percentInterval = setInterval(() => {
                if (this.lyrics == undefined || this.playbackService.isPlaying === false || this.playbackService.canResume === true) {
                    return;
                }

                const currentTime = this.playbackService.getCurrentProgress().progressSeconds;
                this.calculator.calculatePercentage(this.lyrics, currentTime);
                this.detectChangesSafely();
            }, 50);
        }
    }

    private updateLyricProgress(forceScroll: boolean = false): void {
        if (this.lyrics == undefined || !this.lyrics.startTimeStamps || this.lyrics.startTimeStamps.length === 0) {
            return;
        }

        if (this.isSeeking) {
            return;
        }

        const currentTime = this.playbackService.getCurrentProgress().progressSeconds;
        this.calculator.updateCurrentLyric(this.lyrics, currentTime);
        const newIndex = this.calculator.currentIndex;

        if (newIndex !== this.currentIndex || this.previousLyricIndex === -2 || forceScroll) {
            this.currentIndex = newIndex;
            this.previousLyricIndex = newIndex;
            this.scrollToCurrentLyric(forceScroll);
            this.detectChangesSafely();
        }
    }

    private scrollToCurrentLyric(force: boolean = false): void {
        if (this.isUserScrolling && !force) {
            return;
        }

        if (this.scrollTimeout != undefined) {
            clearTimeout(this.scrollTimeout);
        }

        this.scrollTimeout = setTimeout(() => {
            const container = this.lyricsContainer?.nativeElement;

            if (!container) {
                return;
            }

            if (this.currentIndex < 0) {
                container.scrollTo({ top: 0, behavior: 'smooth' });
                return;
            }

            const element = container.querySelector<HTMLElement>(`[data-lyric-index="${this.currentIndex}"]`);

            if (element) {
                const containerRect = container.getBoundingClientRect();
                const elementRect = element.getBoundingClientRect();
                const targetTop =
                    elementRect.top - containerRect.top + container.scrollTop - container.clientHeight / 2 + elementRect.height / 2;

                container.scrollTo({
                    top: Math.max(0, targetTop),
                    behavior: 'smooth',
                });
            }
        }, 30);
    }

    private stopTimers(): void {
        if (this.lyricInterval != undefined) {
            clearInterval(this.lyricInterval);
            this.lyricInterval = undefined;
        }

        if (this.percentInterval != undefined) {
            clearInterval(this.percentInterval);
            this.percentInterval = undefined;
        }
    }

    private clearTimeouts(): void {
        if (this.userScrollTimeout != undefined) {
            clearTimeout(this.userScrollTimeout);
            this.userScrollTimeout = undefined;
        }

        if (this.seekDebounceTimer != undefined) {
            clearTimeout(this.seekDebounceTimer);
            this.seekDebounceTimer = undefined;
        }

        if (this.scrollTimeout != undefined) {
            clearTimeout(this.scrollTimeout);
            this.scrollTimeout = undefined;
        }
    }

    private copyTextToClipboard(text: string): void {
        if (typeof navigator !== 'undefined' && navigator.clipboard != undefined) {
            void navigator.clipboard.writeText(text).catch(() => undefined);
        }
    }

    private detectChangesSafely(): void {
        if (!this.isDestroyed) {
            this.cd.detectChanges();
        }
    }
}
