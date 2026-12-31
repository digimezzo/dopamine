import { Component, HostListener, OnDestroy, OnInit, ViewEncapsulation } from '@angular/core';
import { WindowSize } from '../../../../common/io/window-size';
import { ApplicationBase } from '../../../../common/io/application.base';
import { Subscription } from 'rxjs';
import { PromiseUtils } from '../../../../common/utils/promise-utils';
import { TrackModel } from '../../../../services/track/track-model';
import { LyricsModel } from '../../../../services/lyrics/lyrics-model';
import { LyricsSourceType } from '../../../../common/api/lyrics/lyrics-source-type';
import { PlaybackInformation } from '../../../../services/playback-information/playback-information';
import { AppearanceServiceBase } from '../../../../services/appearance/appearance.service.base';
import { LyricsServiceBase } from '../../../../services/lyrics/lyrics.service.base';
import { StringUtils } from '../../../../common/utils/string-utils';
import { PlaybackCoordinator } from '../../../../services/playback/playback-coordinator';
import { PlaybackInformationService } from '../../../../services/playback-information/playback-information.service';
import { SettingsBase } from '../../../../common/settings/settings.base';

@Component({
    selector: 'app-now-playing-lyrics',
    host: { style: 'display: block; width: 100%; height: 100%;' },
    templateUrl: './now-playing-lyrics.component.html',
    styleUrls: ['./now-playing-lyrics.component.scss'],
    encapsulation: ViewEncapsulation.None,
    standalone: false,
})
export class NowPlayingLyricsComponent implements OnInit, OnDestroy {
    private subscription: Subscription = new Subscription();
    private _lyrics: LyricsModel | undefined;
    private previousTrackPath: string = '';
    private _isBusy: boolean = false;
    private previousRadioTitle: string = '';

    public constructor(
        private appearanceService: AppearanceServiceBase,
        private playbackInformationService: PlaybackInformationService,
        private lyricsService: LyricsServiceBase,
        private application: ApplicationBase,
        public settings: SettingsBase,
        private playbackCoordinator: PlaybackCoordinator,
    ) {}

    public lyricsSourceTypeEnum: typeof LyricsSourceType = LyricsSourceType;

    public coverArtSize: number = 0;
    private paneWidth: number = 0;
    public largeFontSize: number = this.appearanceService.selectedFontSize * 1.7;
    public smallFontSize: number = this.appearanceService.selectedFontSize;

    public onPaneWidthChanged(paneWidth: number): void {
        this.paneWidth = paneWidth;
        this.setSizes();
    }

    @HostListener('window:resize')
    public onResize(): void {
        this.setSizes();
    }

    public get isBusy(): boolean {
        return this._isBusy;
    }

    public get hasLyrics(): boolean {
        return this._lyrics != undefined && !StringUtils.isNullOrWhiteSpace(this._lyrics.plainText);
    }

    public get hasRichLyrics(): boolean {
        return (
            this._lyrics != null &&
            this._lyrics.textLines != undefined &&
            this._lyrics.textLines.length > 0 &&
            this._lyrics.startTimeStamps != undefined &&
            this._lyrics.startTimeStamps.length === this._lyrics.textLines.length
        );
    }

    public get lyrics(): LyricsModel | undefined {
        return this._lyrics;
    }

    public ngOnDestroy(): void {
        this.subscription.unsubscribe();
    }

    public async ngOnInit(): Promise<void> {
        this.setSizes();
        this.initializeSubscriptions();

        if (this.playbackCoordinator.activeSource === 'radio') {
            await this.showRadioLyricsAsync();
            return;
        }

        const currentPlaybackInformation: PlaybackInformation = await this.playbackInformationService.getCurrentPlaybackInformationAsync();
        await this.showLyricsAsync(currentPlaybackInformation.track);
    }

    private initializeSubscriptions(): void {
        this.subscription.add(
            this.playbackInformationService.playingNextTrack$.subscribe((playbackInformation: PlaybackInformation) => {
                PromiseUtils.noAwait(this.showLyricsAsync(playbackInformation.track));
            }),
        );

        this.subscription.add(
            this.playbackInformationService.playingPreviousTrack$.subscribe((playbackInformation: PlaybackInformation) => {
                PromiseUtils.noAwait(this.showLyricsAsync(playbackInformation.track));
            }),
        );

        this.subscription.add(
            this.playbackInformationService.playingNoTrack$.subscribe((playbackInformation: PlaybackInformation) => {
                PromiseUtils.noAwait(this.showLyricsAsync(playbackInformation.track));
            }),
        );

        this.subscription.add(
            this.playbackCoordinator.radioTitleChanged$.subscribe(() => PromiseUtils.noAwait(this.showRadioLyricsAsync())),
        );
    }

    private async showRadioLyricsAsync(): Promise<void> {
        if (this.playbackCoordinator.activeSource !== 'radio') {
            return;
        }

        const radioTitle = this.playbackCoordinator.radioTitle;
        const rawTitle: string = (radioTitle?.artist ?? '') !== '' ? radioTitle!.rawTitle : '';

        if (rawTitle !== '' && rawTitle === this.previousRadioTitle) {
            return;
        }

        this.previousRadioTitle = rawTitle;
        this.previousTrackPath = '';

        if (radioTitle == undefined || rawTitle === '') {
            this._lyrics = undefined;
            this._isBusy = false;
            return;
        }

        this._isBusy = true;
        const lyrics: LyricsModel = await this.lyricsService.getRadioLyricsAsync(radioTitle.artist, radioTitle.title);

        // Another song may have started in the meantime
        if (this.previousRadioTitle === rawTitle) {
            this._lyrics = lyrics;
            this._isBusy = false;
        }
    }

    private setSizes(): void {
        const applicationWindowSize: WindowSize = this.application.getWindowSize();
        const playbackControlsHeight: number = 70;
        const windowControlsHeight: number = 46;
        const horizontalMargin: number = 100;

        // The pane is narrower than the window when the queue is pinned next to it
        const availableWidth: number = (this.paneWidth || applicationWindowSize.width) - horizontalMargin;
        const availableHeight: number = applicationWindowSize.height - (playbackControlsHeight + windowControlsHeight);

        const meanSize = Math.sqrt(availableWidth * availableHeight);
        this.coverArtSize = meanSize / 3;
    }

    private async showLyricsAsync(track: TrackModel | undefined): Promise<void> {
        if (track == undefined) {
            this._lyrics = undefined;
            return;
        }

        if (this.previousTrackPath === track.path && this._lyrics != undefined) {
            return;
        }

        this._isBusy = true;
        this._lyrics = await this.lyricsService.getLyricsAsync(track);
        this._isBusy = false;

        this.previousTrackPath = track.path;
    }
}
