import { Injectable } from '@angular/core';
import { Observable, Subject, Subscription } from 'rxjs';
import { DateTime } from '../../common/date-time';
import { Logger } from '../../common/logger';
import { StringUtils } from '../../common/utils/string-utils';
import { PromiseUtils } from '../../common/utils/promise-utils';

import { PlaybackProgress } from '../playback/playback-progress';
import { PlaybackStarted } from '../playback/playback-started';
import { TrackModel } from '../track/track-model';

import { SignInState } from './sign-in-state';
import { PlaybackService } from '../playback/playback.service';
import { SettingsBase } from '../../common/settings/settings.base';
import { LastfmProvider } from './lastfm.provider';
import { ListenbrainzProvider } from './listenbrainz.provider';

export interface ScrobbleProvider {
    // Unique id of the scrobble provider (e.g. 'lastfm', 'listenbrainz')
    readonly id: string;

    readonly signInStateChanged$: Observable<SignInState>;
    readonly signInState: SignInState;

    isProviderEnabled: boolean;

    initialize(): void;
    signInAsync(): Promise<void>;
    signOut(): void;

    updateNowPlayingAsync(track: TrackModel): Promise<boolean>;
    scrobbleAsync(track: TrackModel, startTime: Date): Promise<boolean>;

    sendTrackLoveAsync(track: TrackModel, love: boolean): Promise<void>;
}

@Injectable({ providedIn: 'root' })
export class ScrobblingService {
    private canScrobble: boolean = false;
    private subscription: Subscription = new Subscription();
    private providers: ScrobbleProvider[] = [];
    private currentTrack: TrackModel;
    private currentTrackUTCStartTime: Date;

    public constructor(
        private playbackService: PlaybackService,
        private dateTime: DateTime,
        private settings: SettingsBase,
        private logger: Logger,
        private lastfmProvider: LastfmProvider,
        private listenbrainzProvider: ListenbrainzProvider,
    ) {
        this.providers = [lastfmProvider, listenbrainzProvider];
    }

    public initialize(): void {
        for (const provider of this.providers) {
            provider.initialize();
        }
        this.initializeSubscriptions();
    }

    private initializeSubscriptions(): void {
        if (!this.providers.some((provider) => provider.isProviderEnabled)) {
            return;
        }

        this.subscription.add(
            this.playbackService.playbackStarted$.subscribe((playbackStarted: PlaybackStarted) =>
                PromiseUtils.noAwait(this.handlePlaybackStartedAsync(playbackStarted)),
            ),
        );

        this.subscription.add(
            this.playbackService.progressChanged$.subscribe((playbackProgress: PlaybackProgress) =>
                PromiseUtils.noAwait(this.handlePlaybackProgressChangedAsync(playbackProgress)),
            ),
        );

        this.subscription.add(
            this.playbackService.playbackFinished$.subscribe((track: TrackModel) =>
                PromiseUtils.noAwait(this.handlePlaybackFinishedAsync(track)),
            ),
        );

        this.subscription.add(this.playbackService.playbackSkipped$.subscribe(() => this.handlePlaybackSkipped()));
    }

    public async sendTrackLoveAsync(track: TrackModel, love: boolean) {
        // We can't send track love for an unknown track title or artist
        if (StringUtils.isNullOrWhiteSpace(track.rawTitle) || StringUtils.isNullOrWhiteSpace(track.rawFirstArtist)) {
            return;
        }

        const activeProviders = this.providers.filter((p) => p.signInState === SignInState.SignedIn);

        await Promise.all(
            activeProviders.map(async (provider) => {
                try {
                    await provider.sendTrackLoveAsync(track, love);
                } catch (e: unknown) {
                    this.logger.error(
                        e,
                        `Could not send '${love ? 'love' : 'unlove'}' to '${provider.id}'`,
                        'ScrobblingService',
                        'sendTrackLoveAsync',
                    );
                }
            }),
        );
    }

    private async handlePlaybackStartedAsync(playbackStarted: PlaybackStarted): Promise<void> {
        // As soon as a track starts playing, send a Now Playing request.
        this.canScrobble = true;
        this.currentTrack = playbackStarted.currentTrack;
        this.currentTrackUTCStartTime = this.dateTime.getUTCDate(new Date());

        const artist: string = this.currentTrack.rawFirstArtist;
        const trackTitle: string = this.currentTrack.rawTitle;

        if (StringUtils.isNullOrWhiteSpace(artist) || StringUtils.isNullOrWhiteSpace(trackTitle)) {
            return;
        }

        const activeProviders = this.providers.filter((p) => p.signInState === SignInState.SignedIn);

        await Promise.all(
            activeProviders.map(async (provider) => {
                try {
                    this.logger.info(
                        `Sending Now Playing update to '${provider.id}' for track '${artist} - ${trackTitle}'`,
                        'ScrobblingService',
                        'handlePlaybackStartedAsync',
                    );
                    await provider.updateNowPlayingAsync(this.currentTrack);
                } catch (e: unknown) {
                    this.logger.error(
                        e,
                        `Could not update Now Playing for track '${artist} - ${trackTitle}' to '${provider.id}'`,
                        'ScrobblingService',
                        'handlePlaybackStartedAsync',
                    );
                }
            }),
        );
    }

    private async handlePlaybackProgressChangedAsync(playbackProgress: PlaybackProgress): Promise<void> {
        if (!this.canScrobble) {
            return;
        }

        if (this.currentTrack == undefined) {
            return;
        }

        const artist: string = this.currentTrack.rawFirstArtist;
        const trackTitle: string = this.currentTrack.rawTitle;

        if (StringUtils.isNullOrWhiteSpace(artist) || StringUtils.isNullOrWhiteSpace(trackTitle)) {
            return;
        }

        // When is a scrobble a scrobble?
        // - The track must be longer than 30 seconds
        // - And the track has been played for at least half its duration, or for 4 minutes (whichever occurs earlier).
        if (playbackProgress.totalSeconds > 30) {
            if (playbackProgress.progressSeconds >= playbackProgress.totalSeconds / 2 || playbackProgress.progressSeconds > 4 * 60) {
                this.canScrobble = false;

                const activeProviders = this.providers.filter((p) => p.signInState === SignInState.SignedIn);
                await this.scrobbleToProvidersAsync(activeProviders, this.currentTrack, this.currentTrackUTCStartTime);
            }
        }
    }

    private async handlePlaybackFinishedAsync(track: TrackModel): Promise<void> {
        // Optionally, short tracks are scrobbled once they have played to completion.
        // canScrobble is false if the user has skipped, or if the track was already scrobbled.
        if (!this.canScrobble || track !== this.currentTrack) {
            return;
        }

        if (track.durationInMilliseconds > 30000) {
            return;
        }

        if (StringUtils.isNullOrWhiteSpace(track.rawFirstArtist) || StringUtils.isNullOrWhiteSpace(track.rawTitle)) {
            return;
        }

        const enabledProviders: ScrobbleProvider[] = [];

        if (this.settings.scrobbleShortTracksToLastFm) {
            enabledProviders.push(this.lastfmProvider);
        }

        if (this.settings.scrobbleShortTracksToListenbrainz) {
            enabledProviders.push(this.listenbrainzProvider);
        }

        const activeProviders = enabledProviders.filter((p) => p.signInState === SignInState.SignedIn);

        this.canScrobble = false;

        await this.scrobbleToProvidersAsync(activeProviders, track, this.currentTrackUTCStartTime);
    }

    private async scrobbleToProvidersAsync(providers: ScrobbleProvider[], track: TrackModel, startTime: Date): Promise<void> {
        const artist: string = track.rawFirstArtist;
        const trackTitle: string = track.rawTitle;

        await Promise.all(
            providers.map(async (provider) => {
                try {
                    const isSuccess = await provider.scrobbleAsync(track, startTime);
                    if (!isSuccess) {
                        this.logger.warn(
                            `Could not Scrobble for track '${artist} - ${trackTitle}' to '${provider.id}'`,
                            'ScrobblingService',
                            'scrobbleToProvidersAsync',
                        );
                    }
                } catch (e: unknown) {
                    this.logger.error(
                        e,
                        `Could not Scrobble for track '${artist} - ${trackTitle}' to '${provider.id}'`,
                        'ScrobblingService',
                        'scrobbleToProvidersAsync',
                    );
                }
            }),
        );
    }

    private handlePlaybackSkipped(): void {
        // When the user skips, we don't allow scrobbling.
        this.canScrobble = false;
    }
}
