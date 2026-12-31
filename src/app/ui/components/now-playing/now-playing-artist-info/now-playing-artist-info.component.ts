import { Component, OnDestroy, OnInit, ViewEncapsulation } from '@angular/core';
import { Subscription } from 'rxjs';
import { PromiseUtils } from '../../../../common/utils/promise-utils';
import { ArtistInformation } from '../../../../services/artist-information/artist-information';
import { PlaybackStarted } from '../../../../services/playback/playback-started';
import { TrackModel } from '../../../../services/track/track-model';
import { PlaybackCoordinator } from '../../../../services/playback/playback-coordinator';
import { PlaybackService } from '../../../../services/playback/playback.service';
import { ArtistInformationServiceBase } from '../../../../services/artist-information/artist-information.service.base';
import { SettingsBase } from '../../../../common/settings/settings.base';
import { StringUtils } from '../../../../common/utils/string-utils';

@Component({
    selector: 'app-now-playing-artist-info',
    host: { style: 'display: block; width: 100%; height: 100%;' },
    templateUrl: './now-playing-artist-info.component.html',
    styleUrls: ['./now-playing-artist-info.component.scss'],
    encapsulation: ViewEncapsulation.None,
    standalone: false,
})
export class NowPlayingArtistInfoComponent implements OnInit, OnDestroy {
    private subscription: Subscription = new Subscription();
    private previousArtistName: string = '';
    private _artist: ArtistInformation = ArtistInformation.empty();
    private _isBusy: boolean = false;

    public constructor(
        private playbackService: PlaybackService,
        private artistInformationService: ArtistInformationServiceBase,
        public settings: SettingsBase,
        private playbackCoordinator: PlaybackCoordinator,
    ) {}

    public get isBusy(): boolean {
        return this._isBusy;
    }

    public get artist(): ArtistInformation {
        return this._artist;
    }

    public async ngOnInit(): Promise<void> {
        this.initializeSubscriptions();
        await this.showArtistInfoAsync(this.currentArtist);
    }

    public ngOnDestroy(): void {
        this.destroySubscriptions();
    }

    public async enableArtistInformationDownloadAsync(): Promise<void> {
        this.settings.downloadArtistInformation = true;

        // Nothing was downloaded for the current artist while downloading was disabled.
        this.previousArtistName = '';
        await this.showArtistInfoAsync(this.currentArtist);
    }

    private initializeSubscriptions(): void {
        this.subscription.add(
            this.playbackService.playbackStarted$.subscribe((playbackStarted: PlaybackStarted) =>
                PromiseUtils.noAwait(this.showArtistInfoAsync(playbackStarted.currentTrack)),
            ),
        );

        this.subscription.add(
            this.playbackCoordinator.radioTitleChanged$.subscribe(() => PromiseUtils.noAwait(this.showArtistInfoAsync(this.currentArtist))),
        );
    }

    // While radio is active, the artist is the one named in the title of the station
    private get currentArtist(): Pick<TrackModel, 'rawFirstArtist'> | undefined {
        if (this.playbackCoordinator.activeSource !== 'radio') {
            return this.playbackService.currentTrack;
        }

        const artist: string = this.playbackCoordinator.radioTitle?.artist ?? '';

        return artist === '' ? undefined : { rawFirstArtist: artist };
    }

    private destroySubscriptions(): void {
        this.subscription.unsubscribe();
    }

    private async showArtistInfoAsync(track: Pick<TrackModel, 'rawFirstArtist'> | undefined): Promise<void> {
        if (track == undefined) {
            this._artist = ArtistInformation.empty();
            this.previousArtistName = '';
            this._isBusy = false;
            return;
        }

        if (!StringUtils.isNullOrWhiteSpace(track.rawFirstArtist) && this.previousArtistName === track.rawFirstArtist) {
            return;
        }

        this.previousArtistName = track.rawFirstArtist;

        this._artist = this.artistInformationService.getQuickArtistInformation(track);

        this._isBusy = true;
        const artist: ArtistInformation = await this.artistInformationService.getArtistInformationAsync(track);

        // Another artist may have started in the meantime
        if (this.previousArtistName === track.rawFirstArtist) {
            this._artist = artist;
            this._isBusy = false;
        }
    }
}
