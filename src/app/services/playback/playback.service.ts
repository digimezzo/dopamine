import { Injectable } from '@angular/core';
import { Observable, Subject, Subscription } from 'rxjs';
import { Logger } from '../../common/logger';
import { MathExtensions } from '../../common/math-extensions';
import { AlbumModel } from '../album/album-model';
import { ArtistModel } from '../artist/artist-model';
import { ArtistType } from '../artist/artist-type';
import { GenreModel } from '../genre/genre-model';
import { PlaylistModel } from '../playlist/playlist-model';
import { TrackModel } from '../track/track-model';
import { TrackModels } from '../track/track-models';
import { LoopMode } from './loop-mode';
import { PlaybackProgress } from './playback-progress';
import { PlaybackStarted } from './playback-started';
import { Queue } from './queue';
import { TrackServiceBase } from '../track/track.service.base';
import { PlaylistServiceBase } from '../playlist/playlist.service.base';
import { SettingsBase } from '../../common/settings/settings.base';
import { NotificationServiceBase } from '../notification/notification.service.base';
import { TrackSorter } from '../../common/sorting/track-sorter';
import { QueuePersister } from './queue-persister';
import { QueueRestoreInfo } from './queue-restore-info';
import { AudioPlayerFactory } from './audio-player/audio-player.factory';
import { IAudioPlayer } from './audio-player/i-audio-player';
import { MediaSessionService } from '../media-session/media-session.service';
import { Track } from '../../data/entities/track';
import { Constants } from '../../common/application/constants';
import { DialogServiceBase } from '../dialog/dialog.service.base';
import { AudioOutputDeviceService } from '../audio-output-device/audio-output-device.service';
import { MetadataService } from '../metadata/metadata.service';

interface PlayRequest {
    track: TrackModel;
    isPlayingPreviousTrack: boolean;
    skipIfUnplayable: boolean;
    numberOfSkippedTracks: number;
}

@Injectable({ providedIn: 'root' })
export class PlaybackService {
    private progressChanged: Subject<PlaybackProgress> = new Subject();
    private playbackStarted: Subject<PlaybackStarted> = new Subject();
    private playbackPaused: Subject<void> = new Subject();
    private playbackResumed: Subject<void> = new Subject();
    private volumeChanged: Subject<number> = new Subject();
    private playbackStopped: Subject<void> = new Subject();
    private playbackSkipped: Subject<void> = new Subject();
    private playbackFinished: Subject<TrackModel> = new Subject();
    private _progress: PlaybackProgress = new PlaybackProgress(0, 0);
    private _volume: number = 0;
    private _loopMode: LoopMode = LoopMode.None;
    private _isShuffled: boolean = false;
    private _isPlaying: boolean = false;
    private _canPause: boolean = false;
    private _canResume: boolean = true;
    private _volumeBeforeMute: number = 0;
    private _playbackSpeed: number = 1;
    private _shouldReportProgress: boolean = false;
    private _progressInterval: number = 0;
    private subscription: Subscription = new Subscription();
    private _audioPlayer: IAudioPlayer;
    private _preloadTimeoutId: NodeJS.Timeout | number | undefined;
    private _trackToPreload: TrackModel | undefined;
    private _queueSaveTimeoutId: NodeJS.Timeout | number | undefined;
    private _playRequest: PlayRequest | undefined;

    public constructor(
        private audioPlayerFactory: AudioPlayerFactory,
        private trackService: TrackServiceBase,
        private playlistService: PlaylistServiceBase,
        private notificationService: NotificationServiceBase,
        private dialogService: DialogServiceBase,
        private mediaSessionService: MediaSessionService,
        private audioOutputDeviceService: AudioOutputDeviceService,
        private metadataService: MetadataService,
        private queuePersister: QueuePersister,
        private trackSorter: TrackSorter,
        private queue: Queue,
        private mathExtensions: MathExtensions,
        private settings: SettingsBase,
        private logger: Logger,
    ) {
        this._audioPlayer = this.audioPlayerFactory.create();
        this.initializeSubscriptions();
        this.applyVolumeFromSettings();
        this._audioPlayer.setPlaybackRate(this._playbackSpeed);
        this._audioPlayer.setPreservesPitch(this.settings.preservePitch);
    }

    public get playbackQueue(): TrackModels {
        const trackModels: TrackModels = new TrackModels();

        if (this.queue.tracks != undefined) {
            // Add tracks to playback queue in playback order so that the user can see what is coming next in the queue
            for (const track of this.queue.tracksInPlaybackOrder) {
                trackModels.addTrack(track);
            }
        }

        return trackModels;
    }

    public get audioPlayer(): IAudioPlayer {
        return this._audioPlayer;
    }

    public get volume(): number {
        return this._volume;
    }

    public set volume(v: number) {
        this.applyVolume(v);
    }

    public get playbackSpeed(): number {
        return this._playbackSpeed;
    }

    public set playbackSpeed(v: number) {
        const clampedSpeed: number = Math.min(3, Math.max(0.5, v));
        const playbackSpeed: number = Math.round((clampedSpeed - 0.5) / 0.05) * 0.05 + 0.5;
        this._playbackSpeed = Math.round(playbackSpeed * 100) / 100;
        this._audioPlayer.setPlaybackRate(this._playbackSpeed);
        this.updateMediaSessionPlaybackState();
    }

    public get canPreservePitch(): boolean {
        return this._audioPlayer.canPreservePitch;
    }

    public get preservePitch(): boolean {
        return this.settings.preservePitch;
    }

    public set preservePitch(v: boolean) {
        this.settings.preservePitch = v;
        this._audioPlayer.setPreservesPitch(v);
    }

    public get progress(): PlaybackProgress {
        return this._progress;
    }

    public get loopMode(): LoopMode {
        return this._loopMode;
    }

    public get isPlaying(): boolean {
        return this._isPlaying;
    }

    public get isShuffled(): boolean {
        return this._isShuffled;
    }

    public get canPause(): boolean {
        return this._canPause;
    }

    public get canResume(): boolean {
        return this._canResume;
    }

    public currentTrack: TrackModel | undefined;

    public progressChanged$: Observable<PlaybackProgress> = this.progressChanged.asObservable();
    public playbackStarted$: Observable<PlaybackStarted> = this.playbackStarted.asObservable();
    public playbackPaused$: Observable<void> = this.playbackPaused.asObservable();
    public playbackResumed$: Observable<void> = this.playbackResumed.asObservable();
    public volumeChanged$: Observable<number> = this.volumeChanged.asObservable();
    public playbackStopped$: Observable<void> = this.playbackStopped.asObservable();
    public playbackSkipped$: Observable<void> = this.playbackSkipped.asObservable();
    public playbackFinished$: Observable<TrackModel> = this.playbackFinished.asObservable();

    public async enqueueAndPlayTracksAsync(tracksToEnqueue: TrackModel[]): Promise<void> {
        if (tracksToEnqueue.length === 0) {
            return;
        }

        this.queue.setTracks(tracksToEnqueue, this.isShuffled);
        this.scheduleQueueSave();

        // Play first track in queue (will be a random track if queue is shuffled)
        const firstTrack: TrackModel | undefined = this.queue.getFirstTrack();

        if (firstTrack != undefined) {
            await this.stopAndPlayAsync(firstTrack, false, true);
        }
    }

    public async enqueueAndPlayTracksStartingFromGivenTrackAsync(tracksToEnqueue: TrackModel[], trackToPlay: TrackModel): Promise<void> {
        if (tracksToEnqueue.length === 0) {
            return;
        }

        if (trackToPlay == undefined) {
            return;
        }

        const enqueuedTracks: TrackModel[] = this.queue.setTracks(tracksToEnqueue, this.isShuffled);
        this.scheduleQueueSave();
        const enqueuedTrackToPlay: TrackModel = enqueuedTracks.filter((x) => x.path === trackToPlay.path)[0];
        await this.stopAndPlayAsync(enqueuedTrackToPlay, false);
    }

    public async enqueueAndPlayArtistAsync(artistToPlay: ArtistModel, artistType: ArtistType): Promise<void> {
        const tracksForArtists: TrackModels = this.trackService.getTracksForArtists([artistToPlay], artistType);
        const orderedTracks: TrackModel[] = this.trackSorter.sortByAlbum(tracksForArtists.tracks);
        await this.enqueueAndPlayTracksAsync(orderedTracks);
    }

    public async enqueueAndPlayGenreAsync(genreToPlay: GenreModel): Promise<void> {
        const tracksForGenre: TrackModels = this.trackService.getTracksForGenres([genreToPlay.name]);
        const orderedTracks: TrackModel[] = this.trackSorter.sortByAlbum(tracksForGenre.tracks);
        await this.enqueueAndPlayTracksAsync(orderedTracks);
    }

    public async enqueueAndPlayAlbumAsync(albumToPlay: AlbumModel): Promise<void> {
        const tracksForAlbum: TrackModels = this.trackService.getTracksForAlbums([albumToPlay.albumKey]);
        const orderedTracks: TrackModel[] = this.trackSorter.sortByAlbum(tracksForAlbum.tracks);
        await this.enqueueAndPlayTracksAsync(orderedTracks);
    }

    public async enqueueAndPlayPlaylistAsync(playlistToPlay: PlaylistModel): Promise<void> {
        const tracksForPlaylist: TrackModels = await this.playlistService.getTracksAsync([playlistToPlay]);
        await this.enqueueAndPlayTracksAsync(tracksForPlaylist.tracks);
    }

    public async addTracksToQueueAsync(tracksToAdd: TrackModel[]): Promise<void> {
        if (tracksToAdd.length === 0) {
            return;
        }

        this.queue.addTracks(tracksToAdd);

        if (!this._isPlaying) {
            this.mediaSessionService.keepAlive();
        }

        this.scheduleQueueSave();
        this.updatePreloadedTrack();
        await this.notifyOfTracksAddedToPlaybackQueueAsync(tracksToAdd.length);
    }

    public async addArtistToQueueAsync(artistToAdd: ArtistModel, artistType: ArtistType): Promise<void> {
        const tracksForArtists: TrackModels = this.trackService.getTracksForArtists([artistToAdd], artistType);
        const orderedTracks: TrackModel[] = this.trackSorter.sortByAlbum(tracksForArtists.tracks);
        await this.addTracksToQueueAsync(orderedTracks);
    }

    public async addGenreToQueueAsync(genreToAdd: GenreModel): Promise<void> {
        if (genreToAdd == undefined) {
            return;
        }

        const tracksForGenre: TrackModels = this.trackService.getTracksForGenres([genreToAdd.name]);
        const orderedTracks: TrackModel[] = this.trackSorter.sortByAlbum(tracksForGenre.tracks);
        await this.addTracksToQueueAsync(orderedTracks);
    }

    public async addAlbumToQueueAsync(albumToAdd: AlbumModel): Promise<void> {
        const tracksForAlbum: TrackModels = this.trackService.getTracksForAlbums([albumToAdd.albumKey]);
        const orderedTracks: TrackModel[] = this.trackSorter.sortByAlbum(tracksForAlbum.tracks);
        await this.addTracksToQueueAsync(orderedTracks);
    }

    public async addPlaylistToQueueAsync(playlistToAdd: PlaylistModel): Promise<void> {
        if (playlistToAdd == undefined) {
            return;
        }

        const tracksForPlaylist: TrackModels = await this.playlistService.getTracksAsync([playlistToAdd]);
        await this.addTracksToQueueAsync(tracksForPlaylist.tracks);
    }

    public async playTracksNextAsync(tracksToAdd: TrackModel[]): Promise<void> {
        if (tracksToAdd.length === 0) {
            return;
        }

        this.queue.addTracksNext(tracksToAdd, this.currentTrack);

        if (!this._isPlaying) {
            this.mediaSessionService.keepAlive();
        }

        this.scheduleQueueSave();
        this.updatePreloadedTrack();
        await this.notifyOfTracksAddedToPlaybackQueueAsync(tracksToAdd.length);
    }

    public async playArtistNextAsync(artistToPlay: ArtistModel, artistType: ArtistType): Promise<void> {
        const tracksForArtists: TrackModels = this.trackService.getTracksForArtists([artistToPlay], artistType);
        const orderedTracks: TrackModel[] = this.trackSorter.sortByAlbum(tracksForArtists.tracks);
        await this.playTracksNextAsync(orderedTracks);
    }

    public async playGenreNextAsync(genreToPlay: GenreModel): Promise<void> {
        if (genreToPlay == undefined) {
            return;
        }

        const tracksForGenre: TrackModels = this.trackService.getTracksForGenres([genreToPlay.name]);
        const orderedTracks: TrackModel[] = this.trackSorter.sortByAlbum(tracksForGenre.tracks);
        await this.playTracksNextAsync(orderedTracks);
    }

    public async playAlbumNextAsync(albumToPlay: AlbumModel): Promise<void> {
        const tracksForAlbum: TrackModels = this.trackService.getTracksForAlbums([albumToPlay.albumKey]);
        const orderedTracks: TrackModel[] = this.trackSorter.sortByAlbum(tracksForAlbum.tracks);
        await this.playTracksNextAsync(orderedTracks);
    }

    public async playPlaylistNextAsync(playlistToPlay: PlaylistModel): Promise<void> {
        if (playlistToPlay == undefined) {
            return;
        }

        const tracksForPlaylist: TrackModels = await this.playlistService.getTracksAsync([playlistToPlay]);
        await this.playTracksNextAsync(tracksForPlaylist.tracks);
    }

    public removeFromQueue(tracksToRemove: TrackModel[]): void {
        if (tracksToRemove.length === 0) {
            return;
        }

        this.queue.removeTracks(tracksToRemove);
        this.scheduleQueueSave();
        this.updatePreloadedTrack();
    }

    public clearQueue(): void {
        this.queue.removeTracks(this.queue.tracks);
        this.scheduleQueueSave();
        this.updatePreloadedTrack();
    }

    public reorderQueue(previousIndex: number, currentIndex: number): void {
        this.queue.moveTrackInPlaybackOrder(previousIndex, currentIndex);
        this.scheduleQueueSave();
        this.updatePreloadedTrack();
    }

    public async playQueuedTrackAsync(trackToPlay: TrackModel): Promise<void> {
        await this.stopAndPlayAsync(trackToPlay, false);
    }

    public toggleLoopMode(): void {
        const oldLoopMode: LoopMode = this._loopMode;

        if (this._loopMode === LoopMode.None) {
            this._loopMode = LoopMode.All;
            this.settings.playbackControlsLoop = 2;
        } else if (this._loopMode === LoopMode.All) {
            this._loopMode = LoopMode.One;
            this.settings.playbackControlsLoop = 1;
        } else {
            this._loopMode = LoopMode.None;
            this.settings.playbackControlsLoop = 0;
        }

        this.updatePreloadedTrack();

        this.logger.info(`Toggled loopMode from ${oldLoopMode} to ${this._loopMode}`, 'PlaybackService', 'toggleLoopMode');
    }

    public toggleIsShuffled(): void {
        this._isShuffled = !this._isShuffled;

        if (this._isShuffled) {
            this.queue.shuffle();
            this.settings.playbackControlsShuffle = 1;
        } else {
            this.queue.unShuffle();
            this.settings.playbackControlsShuffle = 0;
        }

        this.scheduleQueueSave();
        this.updatePreloadedTrack();

        this.logger.info(`Toggled isShuffled from ${!this._isShuffled} to ${this._isShuffled}`, 'PlaybackService', 'toggleIsShuffled');
    }

    public forceShuffled(): void {
        this._isShuffled = true;
        this.queue.shuffle();
        this.scheduleQueueSave();
        this.updatePreloadedTrack();

        this.logger.info(`Forced isShuffled`, 'PlaybackService', 'forceShuffled');
    }

    public pause(): void {
        this.audioPlayer.pause();
        this.postPause();
    }

    private postPause() {
        this._canPause = false;
        this._canResume = true;
        this.pauseUpdatingProgress();
        this.updateMediaSessionPlaybackState();
        this.playbackPaused.next();

        if (this.currentTrack != undefined) {
            this.logger.info(`Pausing '${this.currentTrack.path}'`, 'PlaybackService', 'pause');
        }
    }

    public async resumeAsync(): Promise<void> {
        if (!this.isPlaying) {
            const trackToResume: TrackModel | undefined = this.currentTrack ?? this.queue.getFirstTrack();

            if (trackToResume != undefined) {
                await this.stopAndPlayAsync(trackToResume, false, true);
                return;
            }

            return;
        }

        await this.audioPlayer.resumeAsync();

        this._canPause = true;
        this._canResume = false;
        this.startUpdatingProgress();
        this.playbackResumed.next();

        if (this.currentTrack != undefined) {
            this.logger.info(`Resuming '${this.currentTrack.path}'`, 'PlaybackService', 'resume');
        }
    }

    public async playPreviousAsync(): Promise<void> {
        let trackToPlay: TrackModel | undefined;

        if (this.currentTrack != undefined && this.audioPlayer.progressSeconds > 3) {
            trackToPlay = this.currentTrack;
        } else {
            const allowWrapAround: boolean = this.loopMode === LoopMode.All;
            trackToPlay = this.queue.getPreviousTrack(this.currentTrack, allowWrapAround);
        }

        if (trackToPlay != undefined) {
            await this.stopAndPlayAsync(trackToPlay, true, true);

            return;
        }

        this.stop();
    }

    public async playNextAsync(): Promise<void> {
        this.increaseCountersForCurrentTrackBasedOnProgress();

        const allowWrapAround: boolean = this.loopMode === LoopMode.All;
        const trackToPlay: TrackModel | undefined = this.queue.getNextTrack(this.currentTrack, allowWrapAround);

        if (trackToPlay != undefined) {
            await this.stopAndPlayAsync(trackToPlay, false, true);

            return;
        }

        this.stop();
    }

    public async skipByFractionOfTotalSecondsAsync(fractionOfTotalSeconds: number): Promise<void> {
        const seconds: number = fractionOfTotalSeconds * this.audioPlayer.totalSeconds;
        await this.skipToSecondsAsync(seconds);
    }

    public async skipBySecondsAsync(seconds: number): Promise<void> {
        const progress: PlaybackProgress = this.getCurrentProgress();
        if (!Number.isFinite(progress.totalSeconds) || progress.totalSeconds <= 0 || !Number.isFinite(progress.progressSeconds)) {
            return;
        }

        const targetSeconds: number = Math.min(Math.max(progress.progressSeconds + seconds, 0), progress.totalSeconds);
        await this.skipToSecondsAsync(targetSeconds);
    }

    public async skipToSecondsAsync(seconds: number): Promise<void> {
        if (!Number.isFinite(seconds)) {
            return;
        }

        const maxSeconds: number = this.audioPlayer.totalSeconds > 0 ? this.audioPlayer.totalSeconds : seconds;
        const targetSeconds: number = Math.max(0, Math.min(seconds, maxSeconds));
        await this.audioPlayer.skipToSecondsAsync(targetSeconds);
        this._progress = this.getCurrentProgress();
        this.updateMediaSessionPlaybackState();
        this.progressChanged.next(this._progress);
        this.playbackSkipped.next();
    }

    public async togglePlaybackAsync(): Promise<void> {
        if (this.canPause) {
            this.pause();
        } else {
            await this.resumeAsync();
        }
    }

    public async stopIfPlayingAsync(track: TrackModel): Promise<void> {
        if (this.currentTrack != undefined && this.currentTrack.path === track.path) {
            if (this.queue.numberOfTracks === 1) {
                this.stop();
            } else {
                await this.playNextAsync();
            }
        }
    }

    public toggleMute(): void {
        if (this._volume === 0) {
            this.applyVolume(this._volumeBeforeMute > 0 ? this._volumeBeforeMute : 0.5);
        } else {
            this._volumeBeforeMute = this._volume;
            this.applyVolume(0);
        }
    }

    private async stopAndPlayAsync(
        trackToPlay: TrackModel,
        isPlayingPreviousTrack: boolean,
        skipIfUnplayable: boolean = false,
    ): Promise<void> {
        this.audioPlayer.stop();
        this.logger.info(`Stopping '${this.currentTrack?.path ?? ''}'`, 'PlaybackService', 'stopAndPlay');

        await this.playAsync(trackToPlay, isPlayingPreviousTrack, skipIfUnplayable);
    }

    // Tracks which are chosen by the user aren't skipped if they are unplayable. The user gets an error instead.
    private async playAsync(
        trackToPlay: TrackModel,
        isPlayingPreviousTrack: boolean,
        skipIfUnplayable: boolean = false,
        numberOfSkippedTracks: number = 0,
    ): Promise<void> {
        const playRequest: PlayRequest = { track: trackToPlay, isPlayingPreviousTrack, skipIfUnplayable, numberOfSkippedTracks };
        this._playRequest = playRequest;

        await this.audioPlayer.playAsync(trackToPlay);

        if (playRequest !== this._playRequest) {
            // The track was skipped, or a newer track was requested, while this one was starting.
            return;
        }

        this.postPlay(trackToPlay, isPlayingPreviousTrack);

        if (this.audioPlayer.isPaused) {
            // pause() was called while the track was starting
            this.postPause();
        }
    }

    private postPlay(trackToPlay: TrackModel, isPlayingPreviousTrack: boolean): void {
        this.currentTrack = trackToPlay;
        this._isPlaying = true;
        this._canPause = true;
        this._canResume = false;

        this.applyEffectiveVolumeForCurrentTrack();
        this.logReplayGainAtTrackStart(trackToPlay);

        void this.mediaSessionService.setMetadataAsync(trackToPlay);

        this.startUpdatingProgress();
        this.playbackStarted.next(new PlaybackStarted(trackToPlay, isPlayingPreviousTrack));

        this.logger.info(`Playing '${this.currentTrack.path}'`, 'PlaybackService', 'play');

        this.preloadNextTrackAfterDelay();
    }

    private getTrackToPreload(): TrackModel | undefined {
        if (this.loopMode === LoopMode.One) {
            return undefined;
        }

        return this.queue.getNextTrack(this.currentTrack, this.loopMode === LoopMode.All);
    }

    // Without this, the wrong track would play next after changing the queue, shuffle, loop mode or love.
    public updatePreloadedTrack(): void {
        if (this.currentTrack == undefined || this.getTrackToPreload() === this._trackToPreload) {
            return;
        }

        this.audioPlayer.preloadNext(undefined);
        this.preloadNextTrackAfterDelay(200); // The current track may end soon. The delay prevents loading on every click.
    }

    // Preload sooner when using crossfade to ensure crossfade is ready
    private preloadNextTrackAfterDelay(delayMilliseconds: number = this.settings.useCrossfade ? 500 : 2000): void {
        clearTimeout(this._preloadTimeoutId);

        const nextTrack: TrackModel | undefined = this.getTrackToPreload();
        this._trackToPreload = nextTrack;

        if (nextTrack) {
            this._preloadTimeoutId = setTimeout(() => {
                if (this.currentTrack === undefined) {
                    return;
                }
                this._audioPlayer.preloadNext(nextTrack);
                this.logger.info(`Preloaded '${nextTrack.path}'`, 'PlaybackService', 'preloadNextTrackAfterDelay');
            }, delayMilliseconds);
        }
    }

    private stop(): void {
        this.audioPlayer.stop();
        this._isPlaying = false;
        this._canPause = false;
        this._canResume = true;
        this.stopUpdatingProgress();

        if (this.currentTrack != undefined) {
            this.logger.info(`Stopping '${this.currentTrack.path}'`, 'PlaybackService', 'stop');
        }

        this.currentTrack = undefined;
        this.mediaSessionService.clearMetadata();
        this.playbackStopped.next();
    }

    /**
     * Fully stops playback and resets progress to the start, keeping the current track so that a subsequent resumeAsync() restarts it from the beginning.
     */
    public stopPlayback(): void {
        if (this.currentTrack == undefined) {
            return;
        }

        this.audioPlayer.stop();
        this._isPlaying = false;
        this._canPause = false;
        this._canResume = true;
        this.stopUpdatingProgress();
        this.mediaSessionService.clearMetadata();

        this.logger.info(`Stopping playback for '${this.currentTrack.path}'`, 'PlaybackService', 'stopPlayback');

        this.playbackStopped.next();
    }

    private async playbackFinishedHandlerAsync(): Promise<void> {
        if (this.currentTrack == undefined) {
            // Stopping an empty audio file makes it report again that it finished. Without this check, the queue would restart.
            return;
        }

        this.logger.info(`Track finished: '${this.currentTrack.path}'`, 'PlaybackService', 'playbackFinishedHandler');

        this.increasePlayCountAndDateLastPlayedForCurrentTrack();
        this.notifyOfCurrentTrackFinished();

        if (this.loopMode === LoopMode.One) {
            if (this.currentTrack != undefined) {
                await this.playAsync(this.currentTrack, false);
            }

            return;
        }

        const allowWrapAround: boolean = this.loopMode === LoopMode.All;
        const trackToPlay: TrackModel | undefined = this.queue.getNextTrack(this.currentTrack, allowWrapAround);

        if (trackToPlay != undefined) {
            await this.playAsync(trackToPlay, false, true);

            return;
        }

        this.stop();
    }

    private async playbackFailedHandlerAsync(): Promise<void> {
        if (await this.trySkipUnplayableTrackAsync()) {
            return;
        }

        await this.dialogService.cannotPlayAudioFileAsync();
        this.stop();
        this.mediaSessionService.keepAlive();
    }

    private async trySkipUnplayableTrackAsync(): Promise<boolean> {
        if (this._playRequest == undefined || !this._playRequest.skipIfUnplayable) {
            return false;
        }

        const { track, isPlayingPreviousTrack } = this._playRequest;
        const numberOfSkippedTracks: number = this._playRequest.numberOfSkippedTracks + 1;

        if (numberOfSkippedTracks >= this.queue.numberOfTracks) {
            // None of the tracks can be played. Without this check, looping the queue would never end.
            return false;
        }

        const allowWrapAround: boolean = this.loopMode === LoopMode.All;
        const trackToPlay: TrackModel | undefined = isPlayingPreviousTrack
            ? this.queue.getPreviousTrack(track, allowWrapAround)
            : this.queue.getNextTrack(track, allowWrapAround);

        if (trackToPlay == undefined) {
            return false;
        }

        this.logger.warn(`Skipping '${track.path}' because it cannot be played`, 'PlaybackService', 'trySkipUnplayableTrack');
        await this.playAsync(trackToPlay, isPlayingPreviousTrack, true, numberOfSkippedTracks);

        return true;
    }

    private async playingPreloadedTrackHandler(preloadedTrack: TrackModel): Promise<void> {
        this.increasePlayCountAndDateLastPlayedForCurrentTrack();
        this.notifyOfCurrentTrackFinished();

        if (this.loopMode === LoopMode.One && this.currentTrack != undefined) {
            await this.playAsync(this.currentTrack, false);
            return;
        }

        this.postPlay(preloadedTrack, false);
    }

    private notifyOfCurrentTrackFinished(): void {
        if (this.currentTrack != undefined) {
            this.playbackFinished.next(this.currentTrack);
        }
    }

    private increaseCountersForCurrentTrackBasedOnProgress(): void {
        if (this.progress == undefined) {
            this.logger.warn('Progress was undefined', 'PlaybackService', 'increaseCountersForCurrentTrackBasedOnProgress');

            return;
        }

        if (this.progress.progressPercent <= 80) {
            this.increaseSkipCountForCurrentTrack();
        } else {
            this.increasePlayCountAndDateLastPlayedForCurrentTrack();
        }
    }

    private increasePlayCountAndDateLastPlayedForCurrentTrack(): void {
        if (this.currentTrack == undefined) {
            this.logger.warn('CurrentTrack is undefined', 'PlaybackService', 'increasePlayCountAndDateLastPlayedForCurrentTrack');

            return;
        }

        this.currentTrack.increasePlayCountAndDateLastPlayed();
        this.trackService.savePlayCountAndDateLastPlayed(this.currentTrack);
    }

    private increaseSkipCountForCurrentTrack(): void {
        if (this.currentTrack == undefined) {
            this.logger.warn('CurrentTrack is undefined', 'PlaybackService', 'increaseSkipCountForCurrentTrack');

            return;
        }

        this.currentTrack.increaseSkipCount();
        this.trackService.saveSkipCount(this.currentTrack);
    }

    private updateQueueTrackLove(trackWithUpToDateLove: TrackModel): void {
        for (const track of this.queue.tracks ?? []) {
            if (track.path === trackWithUpToDateLove.path) {
                track.love = trackWithUpToDateLove.love;
            }
        }

        this.updatePreloadedTrack();
    }

    private initializeSubscriptions(): void {
        this.subscription.add(
            this.metadataService.loveSaved$.subscribe((track: TrackModel) => {
                this.updateQueueTrackLove(track);
            }),
        );

        this.subscription.add(
            this.audioPlayer.playbackFinished$.subscribe(() => {
                void this.playbackFinishedHandlerAsync();
            }),
        );

        this.subscription.add(
            this.audioPlayer.playbackFailed$.subscribe(() => {
                void this.playbackFailedHandlerAsync();
            }),
        );
        this.subscription.add(
            this.audioPlayer.playingPreloadedTrack$.subscribe((preloadedTrack: TrackModel) => {
                void this.playingPreloadedTrackHandler(preloadedTrack);
            }),
        );

        this.subscription.add(
            this.audioOutputDeviceService.usedDeviceRemoved$.subscribe(() => {
                if (this.canPause) {
                    this.pause();
                }
            }),
        );

        this.subscription.add(
            this.mediaSessionService.playEvent$.subscribe(() => {
                void this.togglePlaybackAsync();
            }),
        );

        this.subscription.add(
            this.mediaSessionService.pauseEvent$.subscribe(() => {
                void this.togglePlaybackAsync();
            }),
        );

        this.subscription.add(
            this.mediaSessionService.previousTrackEvent$.subscribe(() => {
                void this.playPreviousAsync();
            }),
        );

        this.subscription.add(
            this.mediaSessionService.nextTrackEvent$.subscribe(() => {
                void this.playNextAsync();
            }),
        );
    }

    private applyVolumeFromSettings(): void {
        this._volume = this.settings.volume;
        this.applyEffectiveVolumeForCurrentTrack();
    }

    private applyVolume(volume: number): void {
        const volumeToSet: number = this.mathExtensions.clamp(volume, 0, 1);
        this._volume = volumeToSet;
        this.settings.volume = volumeToSet;
        this.applyEffectiveVolumeForCurrentTrack();
        this.volumeChanged.next(volumeToSet);
    }

    private applyEffectiveVolumeForCurrentTrack(): void {
        const replayGainComputation = this.computeReplayGain(this.currentTrack);
        this.audioPlayer.setVolume(this._volume, replayGainComputation.multiplier);
    }

    private computeReplayGain(track: TrackModel | undefined): {
        mode: 'track' | 'album';
        gainDb: number;
        peak: number;
        preAmpDb: number;
        clippingEnabled: boolean;
        clippingCap?: number;
        multiplierBeforeClipping: number;
        multiplier: number;
        reason: string;
    } {
        const mode: 'track' | 'album' = this.settings.replayGainMode === 'album' ? 'album' : 'track';

        if (track == undefined) {
            return {
                mode,
                gainDb: 0,
                peak: 0,
                preAmpDb: this.settings.replayGainPreAmp,
                clippingEnabled: this.settings.replayGainPreventClipping,
                multiplierBeforeClipping: 1,
                multiplier: 1,
                reason: 'no-track',
            };
        }

        if (!this.settings.useReplayGainNormalization) {
            return {
                mode,
                gainDb: mode === 'album' ? track.replayGainAlbumGain : track.replayGainTrackGain,
                peak: mode === 'album' ? track.replayGainAlbumPeak : track.replayGainTrackPeak,
                preAmpDb: this.settings.replayGainPreAmp,
                clippingEnabled: this.settings.replayGainPreventClipping,
                multiplierBeforeClipping: 1,
                multiplier: 1,
                reason: 'normalization-disabled',
            };
        }

        // Per RG spec: use the requested mode's tags, but fall back to the other
        // mode if the requested mode has no tags. If neither has tags, use unity gain.
        let gainDb: number;
        let peak: number;
        let reason: string = 'applied';

        const primaryGain: number = mode === 'album' ? track.replayGainAlbumGain : track.replayGainTrackGain;
        const primaryPeak: number = mode === 'album' ? track.replayGainAlbumPeak : track.replayGainTrackPeak;
        const fallbackGain: number = mode === 'album' ? track.replayGainTrackGain : track.replayGainAlbumGain;
        const fallbackPeak: number = mode === 'album' ? track.replayGainTrackPeak : track.replayGainAlbumPeak;

        if (primaryGain !== 0 || primaryPeak !== 0) {
            gainDb = primaryGain;
            peak = primaryPeak;
        } else if (fallbackGain !== 0 || fallbackPeak !== 0) {
            gainDb = fallbackGain;
            peak = fallbackPeak;
            reason = 'applied-fallback';
        } else {
            return {
                mode,
                gainDb: 0,
                peak: 0,
                preAmpDb: this.settings.replayGainPreAmp,
                clippingEnabled: this.settings.replayGainPreventClipping,
                multiplierBeforeClipping: 1,
                multiplier: 1,
                reason: 'no-replaygain-tag',
            };
        }

        // Per RG spec: if peak metadata is unavailable, assume 1.0
        if (peak === 0) {
            peak = 1;
        }

        const preAmpDb: number = this.settings.replayGainPreAmp;
        const multiplierBeforeClipping: number = Math.pow(10, (gainDb + preAmpDb) / 20);
        let multiplier: number = multiplierBeforeClipping;
        let clippingCap: number | undefined;

        // Per RG spec: min(10^((RG + Gpreamp) / 20), 1 / peak)
        if (this.settings.replayGainPreventClipping) {
            clippingCap = 1 / peak;
            multiplier = Math.min(multiplier, clippingCap);
            if (multiplier < multiplierBeforeClipping) {
                reason = reason === 'applied-fallback' ? 'applied-fallback-with-clipping-cap' : 'applied-with-clipping-cap';
            }
        }

        return {
            mode,
            gainDb,
            peak,
            preAmpDb,
            clippingEnabled: this.settings.replayGainPreventClipping,
            clippingCap,
            multiplierBeforeClipping,
            multiplier,
            reason,
        };
    }

    private logReplayGainAtTrackStart(track: TrackModel): void {
        if (!this.settings.logReplayGainAtTrackStart || !this.settings.useReplayGainNormalization) {
            return;
        }

        const replayGainComputation = this.computeReplayGain(track);
        const peakAfterGain: number = replayGainComputation.peak * replayGainComputation.multiplier;

        this.logger.info(
            `ReplayGain start '${track.path}': mode=${replayGainComputation.mode}, gainDb=${replayGainComputation.gainDb}, peak=${replayGainComputation.peak}, peakAfterGain=${peakAfterGain}, preAmpDb=${replayGainComputation.preAmpDb}, preventClipping=${replayGainComputation.clippingEnabled}, multiplierBeforeClipping=${replayGainComputation.multiplierBeforeClipping}, multiplier=${replayGainComputation.multiplier}, clippingCap=${replayGainComputation.clippingCap ?? 'n/a'}, baseVolume=${this._volume}, reason=${replayGainComputation.reason}`,
            'PlaybackService',
            'logReplayGainAtTrackStart',
        );
    }

    private async notifyOfTracksAddedToPlaybackQueueAsync(numberOfAddedTracks: number): Promise<void> {
        if (numberOfAddedTracks === 1) {
            await this.notificationService.singleTrackAddedToPlaybackQueueAsync();
        } else {
            await this.notificationService.multipleTracksAddedToPlaybackQueueAsync(numberOfAddedTracks);
        }
    }

    public async RestoreQueueIfNeededAsync(): Promise<void> {
        if (this.settings.rememberPlaybackStateAfterRestart) {
            if (this.settings.playbackControlsLoop !== 0) {
                this._loopMode = this.settings.playbackControlsLoop === 1 ? LoopMode.One : LoopMode.All;
            }

            if (this.settings.playbackControlsShuffle === 1) {
                this._isShuffled = true;
            }

            await this.restoreQueueAsync();
        }
    }

    public saveQueue(): void {
        if (this._queueSaveTimeoutId !== undefined && this._queueSaveTimeoutId !== null) {
            clearTimeout(this._queueSaveTimeoutId);
            this._queueSaveTimeoutId = undefined;
        }

        if (this.settings.rememberPlaybackStateAfterRestart) {
            this.queuePersister.save(this.queue, this.currentTrack, this.progress.progressSeconds);
        }
    }

    private scheduleQueueSave(): void {
        if (!this.settings.rememberPlaybackStateAfterRestart) {
            return;
        }

        if (this._queueSaveTimeoutId !== undefined && this._queueSaveTimeoutId !== null) {
            clearTimeout(this._queueSaveTimeoutId);
        }

        this._queueSaveTimeoutId = setTimeout(() => {
            this.saveQueue();
        }, Constants.playlistsSaveDelayMilliseconds);
    }

    private async startPausedAsync(track: TrackModel, skipSeconds: number): Promise<void> {
        this.logger.info(`Starting playback paused for track: ${track.path} at ${skipSeconds} seconds`, 'PlaybackService', 'startPaused');
        await this.audioPlayer.startPausedAsync(track, skipSeconds);
        this.postPlay(track, false);
        this.postPause();
        this.startUpdatingProgress();
    }

    private async restoreQueueAsync(): Promise<void> {
        // If already playing (e.g. from double-clicking files), do not restore queue.
        if (this.currentTrack) {
            this.logger.info('Playback already in progress, not restoring playback queue', 'PlaybackService', 'restoreQueue');
            return;
        }

        this.logger.info('Restoring playback queue', 'PlaybackService', 'restoreQueue');

        const info: QueueRestoreInfo = await this.queuePersister.restoreAsync();

        // Playback may have started while the files were being read
        if (this.currentTrack) {
            return;
        }

        this.queue.restoreTracks(info.tracks, info.playbackOrder);
        this.logger.info(`Restored ${info.tracks.length} tracks to playback queue`, 'PlaybackService', 'restoreQueue');

        if (info.playingTrack) {
            this.logger.info(
                `Restoring playback to track: ${info.playingTrack.path} at ${info.progressSeconds} seconds`,
                'PlaybackService',
                'restoreQueue',
            );
            await this.startPausedAsync(info.playingTrack, info.progressSeconds);
        } else if (info.tracks.length > 0) {
            this.mediaSessionService.keepAlive();
        }
    }

    public getCurrentProgress(): PlaybackProgress {
        return new PlaybackProgress(this.audioPlayer.progressSeconds, this.audioPlayer.totalSeconds);
    }

    private updateMediaSessionPlaybackState(): void {
        if (this.currentTrack == undefined || !this._isPlaying) {
            return;
        }

        this.mediaSessionService.updatePlaybackState(
            this.audioPlayer.totalSeconds,
            this.audioPlayer.progressSeconds,
            this._playbackSpeed,
            this._canPause,
        );
    }

    private reportProgress(): void {
        if (this._shouldReportProgress) {
            this._progress = this.getCurrentProgress();
            this.updateMediaSessionPlaybackState();
            this.progressChanged.next(this._progress);
        }
    }

    private startUpdatingProgress(): void {
        this._shouldReportProgress = true;
        this.reportProgress();

        if (this._progressInterval === 0) {
            this._progressInterval = window.setInterval(() => {
                this.reportProgress();
            }, 500);
        }
    }

    public stopUpdatingProgress(): void {
        this.pauseUpdatingProgress();
        this._progress = new PlaybackProgress(0, 0);
        this.progressChanged.next(this._progress);
    }

    public pauseUpdatingProgress(): void {
        this._shouldReportProgress = false;
    }

    public updateQueueTracks(tracks: Track[]): void {
        const tracksInQueue: TrackModel[] = this.queue.tracks.filter((qt) => tracks.map((t) => t.path).includes(qt.path));

        for (const trackInQueue of tracksInQueue) {
            const trackToSet = tracks.find((t) => t.path === trackInQueue.path);

            if (trackToSet) {
                trackInQueue.setTrack(trackToSet);

                if (this.currentTrack && this.currentTrack.path === trackInQueue.path) {
                    this.currentTrack = trackInQueue;
                    this.applyEffectiveVolumeForCurrentTrack();
                    // this.playbackStarted.next(new PlaybackStarted(trackInQueue, false));
                }
            }
        }
    }
}
