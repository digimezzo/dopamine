/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/no-unsafe-argument */
/* eslint-disable @typescript-eslint/no-unsafe-return */
/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/no-floating-promises */
import { Injectable } from '@angular/core';
import { SettingsBase } from './settings.base';
import { ipcRenderer } from 'electron';

@Injectable()
export class Settings implements SettingsBase {
    private cachedAlbumKeyIndex: string = '-1';

    private cache = new Map<string, any>();
    private ready = false;

    private get<T>(key: string): T {
        if (!this.ready) throw new Error('Settings not initialized yet');
        return this.cache.get(key);
    }

    private async set<T>(key: string, value: T) {
        this.cache.set(key, value);
        await ipcRenderer.invoke('settings:set', key, value);
    }

    public async initializeAsync(): Promise<void> {
        const all = await ipcRenderer.invoke('settings:getAll');
        Object.entries(all).forEach(([k, v]) => this.cache.set(k, v));
        this.ready = true;

        // Older versions allowed both. Crossfade took precedence, so keep it.
        if (this.useCrossfade && this.useGaplessPlayback) {
            this.useGaplessPlayback = false;
        }
    }

    // defaultLanguage
    public get defaultLanguage(): string {
        return 'en';
    }

    // language
    public get language(): string {
        return this.get<string>('language');
    }

    public set language(v: string) {
        this.set<string>('language', v);
    }

    public get searchShortcut(): string {
        return this.get<string>('searchShortcut');
    }

    public set searchShortcut(v: string) {
        this.set('searchShortcut', v);
    }

    public get refreshCollectionShortcut(): string {
        return this.get<string>('refreshCollectionShortcut');
    }

    public set refreshCollectionShortcut(v: string) {
        this.set('refreshCollectionShortcut', v);
    }

    public get skipBackwardShortcut(): string {
        return this.get<string>('skipBackwardShortcut');
    }

    public set skipBackwardShortcut(v: string) {
        this.set('skipBackwardShortcut', v);
    }

    public get skipForwardShortcut(): string {
        return this.get<string>('skipForwardShortcut');
    }

    public set skipForwardShortcut(v: string) {
        this.set('skipForwardShortcut', v);
    }

    public get previousTrackShortcut(): string {
        return this.get<string>('previousTrackShortcut');
    }

    public set previousTrackShortcut(v: string) {
        this.set('previousTrackShortcut', v);
    }

    public get nextTrackShortcut(): string {
        return this.get<string>('nextTrackShortcut');
    }

    public set nextTrackShortcut(v: string) {
        this.set('nextTrackShortcut', v);
    }

    // albumKeyIndex
    public get albumKeyIndex(): string {
        if (this.cachedAlbumKeyIndex === '-1') {
            this.setCachedAlbumKeyIndex();
        }

        return this.cachedAlbumKeyIndex;
    }

    private setCachedAlbumKeyIndex(): void {
        if (this.albumsDefinedByFolders) {
            this.cachedAlbumKeyIndex = '3';
            return;
        }

        if (this.albumsDefinedByTitle) {
            this.cachedAlbumKeyIndex = '2';
            return;
        }

        this.cachedAlbumKeyIndex = '';
    }

    // checkForUpdates
    public get checkForUpdates(): boolean {
        return this.get<boolean>('checkForUpdates');
    }

    public set checkForUpdates(v: boolean) {
        this.set('checkForUpdates', v);
    }

    // checkForUpdatesIncludesPreReleases
    public get checkForUpdatesIncludesPreReleases(): boolean {
        return this.get<boolean>('checkForUpdatesIncludesPreReleases');
    }

    public set checkForUpdatesIncludesPreReleases(v: boolean) {
        this.set('checkForUpdatesIncludesPreReleases', v);
    }

    // useSystemTitleBar
    public get useSystemTitleBar(): boolean {
        return this.get<boolean>('useSystemTitleBar');
    }

    public set useSystemTitleBar(v: boolean) {
        this.set('useSystemTitleBar', v);
    }

    // zoomPercentage
    public get zoomPercentage(): number {
        return this.get<number>('zoomPercentage');
    }

    public set zoomPercentage(v: number) {
        this.set('zoomPercentage', v);
    }

    // fontSize
    public get fontSize(): number {
        return this.get<number>('fontSize');
    }

    public set fontSize(v: number) {
        this.set('fontSize', v);
    }

    // theme
    public get theme(): string {
        return this.get<string>('theme');
    }

    public set theme(v: string) {
        this.set('theme', v);
    }

    // showWelcome
    public get showWelcome(): boolean {
        return this.get<boolean>('showWelcome');
    }

    public set showWelcome(v: boolean) {
        this.set('showWelcome', v);
    }

    // followSystemTheme
    public get followSystemTheme(): boolean {
        return this.get<boolean>('followSystemTheme');
    }

    public set followSystemTheme(v: boolean) {
        this.set('followSystemTheme', v);
    }

    // useLightBackgroundTheme
    public get useLightBackgroundTheme(): boolean {
        return this.get<boolean>('useLightBackgroundTheme');
    }

    public set useLightBackgroundTheme(v: boolean) {
        this.set('useLightBackgroundTheme', v);
    }

    // followSystemColor
    public get followSystemColor(): boolean {
        return this.get<boolean>('followSystemColor');
    }

    public set followSystemColor(v: boolean) {
        this.set('followSystemColor', v);
    }

    // followAlbumCoverColor
    public get followAlbumCoverColor(): boolean {
        return this.get<boolean>('followAlbumCoverColor');
    }

    public set followAlbumCoverColor(v: boolean) {
        this.set('followAlbumCoverColor', v);
    }

    // skipRemovedFilesDuringRefresh
    public get skipRemovedFilesDuringRefresh(): boolean {
        return this.get<boolean>('skipRemovedFilesDuringRefresh');
    }

    public set skipRemovedFilesDuringRefresh(v: boolean) {
        this.set('skipRemovedFilesDuringRefresh', v);
    }

    // downloadMissingAlbumCovers
    public get downloadMissingAlbumCovers(): boolean {
        return this.get<boolean>('downloadMissingAlbumCovers');
    }

    public set downloadMissingAlbumCovers(v: boolean) {
        this.set('downloadMissingAlbumCovers', v);
    }

    // downloadArtistImages
    public get downloadArtistImages(): boolean {
        return this.get<boolean>('downloadArtistImages');
    }

    public set downloadArtistImages(v: boolean) {
        this.set('downloadArtistImages', v);
    }

    // showArtistImages
    public get showArtistImages(): boolean {
        return this.get<boolean>('showArtistImages');
    }

    public set showArtistImages(v: boolean) {
        this.set('showArtistImages', v);
    }

    // showArtistImagesAsBackground
    public get showArtistImagesAsBackground(): boolean {
        return this.get<boolean>('showArtistImagesAsBackground');
    }

    public set showArtistImagesAsBackground(v: boolean) {
        this.set('showArtistImagesAsBackground', v);
    }

    // showAllFoldersInCollection
    public get showAllFoldersInCollection(): boolean {
        return this.get<boolean>('showAllFoldersInCollection');
    }

    public set showAllFoldersInCollection(v: boolean) {
        this.set('showAllFoldersInCollection', v);
    }

    // refreshCollectionAutomatically
    public get refreshCollectionAutomatically(): boolean {
        return this.get<boolean>('refreshCollectionAutomatically');
    }

    public set refreshCollectionAutomatically(v: boolean) {
        this.set('refreshCollectionAutomatically', v);
    }

    // albumsRightPaneWidthPercent
    public get albumsRightPaneWidthPercent(): number {
        return this.get<number>('albumsRightPaneWidthPercent');
    }

    public set albumsRightPaneWidthPercent(v: number) {
        this.set('albumsRightPaneWidthPercent', v);
    }

    // pinPlaybackQueue
    public get pinPlaybackQueue(): boolean {
        return this.get<boolean>('pinPlaybackQueue');
    }

    public set pinPlaybackQueue(v: boolean) {
        this.set('pinPlaybackQueue', v);
    }

    // playbackQueuePaneWidthPercent
    public get playbackQueuePaneWidthPercent(): number {
        return this.get<number>('playbackQueuePaneWidthPercent');
    }

    public set playbackQueuePaneWidthPercent(v: number) {
        this.set('playbackQueuePaneWidthPercent', v);
    }

    // foldersLeftPaneWidthPercent
    public get foldersLeftPaneWidthPercent(): number {
        return this.get<number>('foldersLeftPaneWidthPercent');
    }

    public set foldersLeftPaneWidthPercent(v: number) {
        this.set('foldersLeftPaneWidthPercent', v);
    }

    // artistsLeftPaneWidthPercent
    public get artistsLeftPaneWidthPercent(): number {
        return this.get<number>('artistsLeftPaneWidthPercent');
    }

    public set artistsLeftPaneWidthPercent(v: number) {
        this.set('artistsLeftPaneWidthPercent', v);
    }

    // artistsRightPaneWidthPercent
    public get artistsRightPaneWidthPercent(): number {
        return this.get<number>('artistsRightPaneWidthPercent');
    }

    public set artistsRightPaneWidthPercent(v: number) {
        this.set('artistsRightPaneWidthPercent', v);
    }

    // genresLeftPaneWidthPercent
    public get genresLeftPaneWidthPercent(): number {
        return this.get<number>('genresLeftPaneWidthPercent');
    }

    public set genresLeftPaneWidthPercent(v: number) {
        this.set('genresLeftPaneWidthPercent', v);
    }

    // genresRightPaneWidthPercent
    public get genresRightPaneWidthPercent(): number {
        return this.get<number>('genresRightPaneWidthPercent');
    }

    public set genresRightPaneWidthPercent(v: number) {
        this.set('genresRightPaneWidthPercent', v);
    }

    // playlistsLeftPaneWidthPercent
    public get playlistsLeftPaneWidthPercent(): number {
        return this.get<number>('playlistsLeftPaneWidthPercent');
    }

    public set playlistsLeftPaneWidthPercent(v: number) {
        this.set('playlistsLeftPaneWidthPercent', v);
    }

    // playlistsRightPaneWidthPercent
    public get playlistsRightPaneWidthPercent(): number {
        return this.get<number>('playlistsRightPaneWidthPercent');
    }

    public set playlistsRightPaneWidthPercent(v: number) {
        this.set('playlistsRightPaneWidthPercent', v);
    }

    // volume
    public get volume(): number {
        return this.get<number>('volume');
    }

    public set volume(v: number) {
        this.set('volume', v);
    }

    // selectedCollectionPage
    public get selectedCollectionPage(): number {
        return this.get<number>('selectedCollectionPage');
    }

    public set selectedCollectionPage(v: number) {
        this.set('selectedCollectionPage', v);
    }

    // foldersTabOpenedFolder
    public get foldersTabOpenedFolder(): string {
        return this.get<string>('foldersTabOpenedFolder');
    }

    public set foldersTabOpenedFolder(v: string) {
        this.set('foldersTabOpenedFolder', v);
    }

    // foldersTabOpenedSubfolder
    public get foldersTabOpenedSubfolder(): string {
        return this.get<string>('foldersTabOpenedSubfolder');
    }

    public set foldersTabOpenedSubfolder(v: string) {
        this.set('foldersTabOpenedSubfolder', v);
    }

    // foldersTabSelectedTrackOrder
    public get foldersTabSelectedTrackOrder(): string {
        return this.get<string>('foldersTabSelectedTrackOrder');
    }

    public set foldersTabSelectedTrackOrder(v: string) {
        this.set('foldersTabSelectedTrackOrder', v);
    }

    // albumsTabSelectedAlbum
    public get albumsTabSelectedAlbum(): string {
        return this.get<string>('albumsTabSelectedAlbum');
    }

    public set albumsTabSelectedAlbum(v: string) {
        this.set('albumsTabSelectedAlbum', v);
    }

    // albumsTabSelectedAlbumOrder
    public get albumsTabSelectedAlbumOrder(): string {
        return this.get<string>('albumsTabSelectedAlbumOrder');
    }

    public set albumsTabSelectedAlbumOrder(v: string) {
        this.set('albumsTabSelectedAlbumOrder', v);
    }

    // albumsTabSelectedTrackOrder
    public get albumsTabSelectedTrackOrder(): string {
        return this.get<string>('albumsTabSelectedTrackOrder');
    }

    public set albumsTabSelectedTrackOrder(v: string) {
        this.set('albumsTabSelectedTrackOrder', v);
    }

    // artistsTabSelectedArtistType
    public get artistsTabSelectedArtistType(): string {
        return this.get<string>('artistsTabSelectedArtistType');
    }

    public set artistsTabSelectedArtistType(v: string) {
        this.set('artistsTabSelectedArtistType', v);
    }

    // artistsTabSelectedArtist
    public get artistsTabSelectedArtist(): string {
        return this.get<string>('artistsTabSelectedArtist');
    }

    public set artistsTabSelectedArtist(v: string) {
        this.set('artistsTabSelectedArtist', v);
    }

    // artistsTabSelectedArtistOrder
    public get artistsTabSelectedArtistOrder(): string {
        return this.get<string>('artistsTabSelectedArtistOrder');
    }

    public set artistsTabSelectedArtistOrder(v: string) {
        this.set('artistsTabSelectedArtistOrder', v);
    }

    // artistsTabSelectedAlbum
    public get artistsTabSelectedAlbum(): string {
        return this.get<string>('artistsTabSelectedAlbum');
    }

    public set artistsTabSelectedAlbum(v: string) {
        this.set('artistsTabSelectedAlbum', v);
    }

    // artistsTabSelectedAlbumOrder
    public get artistsTabSelectedAlbumOrder(): string {
        return this.get<string>('artistsTabSelectedAlbumOrder');
    }

    public set artistsTabSelectedAlbumOrder(v: string) {
        this.set('artistsTabSelectedAlbumOrder', v);
    }

    // artistsTabSelectedTrackOrder
    public get artistsTabSelectedTrackOrder(): string {
        return this.get<string>('artistsTabSelectedTrackOrder');
    }

    public set artistsTabSelectedTrackOrder(v: string) {
        this.set('artistsTabSelectedTrackOrder', v);
    }

    // genresTabSelectedGenre
    public get genresTabSelectedGenre(): string {
        return this.get<string>('genresTabSelectedGenre');
    }

    public set genresTabSelectedGenre(v: string) {
        this.set('genresTabSelectedGenre', v);
    }

    // genresTabSelectedAlbum
    public get genresTabSelectedAlbum(): string {
        return this.get<string>('genresTabSelectedAlbum');
    }

    public set genresTabSelectedAlbum(v: string) {
        this.set('genresTabSelectedAlbum', v);
    }

    // genresTabSelectedGenreOrder
    public get genresTabSelectedGenreOrder(): string {
        return this.get<string>('genresTabSelectedGenreOrder');
    }

    public set genresTabSelectedGenreOrder(v: string) {
        this.set('genresTabSelectedGenreOrder', v);
    }

    // genresTabSelectedAlbumOrder
    public get genresTabSelectedAlbumOrder(): string {
        return this.get<string>('genresTabSelectedAlbumOrder');
    }

    public set genresTabSelectedAlbumOrder(v: string) {
        this.set('genresTabSelectedAlbumOrder', v);
    }

    // genresTabSelectedTrackOrder
    public get genresTabSelectedTrackOrder(): string {
        return this.get<string>('genresTabSelectedTrackOrder');
    }

    public set genresTabSelectedTrackOrder(v: string) {
        this.set('genresTabSelectedTrackOrder', v);
    }

    // playlistsTabSelectedPlaylistFolder
    public get playlistsTabSelectedPlaylistFolder(): string {
        return this.get<string>('playlistsTabSelectedPlaylistFolder');
    }

    public set playlistsTabSelectedPlaylistFolder(v: string) {
        this.set('playlistsTabSelectedPlaylistFolder', v);
    }

    // playlistsTabSelectedPlaylist
    public get playlistsTabSelectedPlaylist(): string {
        return this.get<string>('playlistsTabSelectedPlaylist');
    }

    public set playlistsTabSelectedPlaylist(v: string) {
        this.set('playlistsTabSelectedPlaylist', v);
    }

    // playlistsTabSelectedPlaylistOrder
    public get playlistsTabSelectedPlaylistOrder(): string {
        return this.get<string>('playlistsTabSelectedPlaylistOrder');
    }

    public set playlistsTabSelectedPlaylistOrder(v: string) {
        this.set('playlistsTabSelectedPlaylistOrder', v);
    }

    // playlistsTabSelectedTrackOrder
    public get playlistsTabSelectedTrackOrder(): string {
        return this.get<string>('playlistsTabSelectedTrackOrder');
    }

    public set playlistsTabSelectedTrackOrder(v: string) {
        this.set('playlistsTabSelectedTrackOrder', v);
    }

    // enableDiscordRichPresence
    public get enableDiscordRichPresence(): boolean {
        return this.get<boolean>('enableDiscordRichPresence');
    }

    public set enableDiscordRichPresence(v: boolean) {
        this.set('enableDiscordRichPresence', v);
    }

    // enableLastFmScrobbling
    public get enableLastFmScrobbling(): boolean {
        return this.get<boolean>('enableLastFmScrobbling');
    }

    public set enableLastFmScrobbling(v: boolean) {
        this.set('enableLastFmScrobbling', v);
    }

    // scrobbleShortTracksToLastFm
    public get scrobbleShortTracksToLastFm(): boolean {
        return this.get<boolean>('scrobbleShortTracksToLastFm');
    }

    public set scrobbleShortTracksToLastFm(v: boolean) {
        this.set('scrobbleShortTracksToLastFm', v);
    }

    // scrobbleShortTracksToListenbrainz
    public get scrobbleShortTracksToListenbrainz(): boolean {
        return this.get<boolean>('scrobbleShortTracksToListenbrainz');
    }

    public set scrobbleShortTracksToListenbrainz(v: boolean) {
        this.set('scrobbleShortTracksToListenbrainz', v);
    }

    // enableListenbrainzScrobbling
    public get enableListenbrainzScrobbling(): boolean {
        return this.get<boolean>('enableListenbrainzScrobbling');
    }

    public set enableListenbrainzScrobbling(v: boolean) {
        this.set('enableListenbrainzScrobbling', v);
    }

    // showIconInNotificationArea
    public get showIconInNotificationArea(): boolean {
        return this.get<boolean>('showIconInNotificationArea');
    }

    public set showIconInNotificationArea(v: boolean) {
        this.set('showIconInNotificationArea', v);
    }

    // minimizeToNotificationArea
    public get minimizeToNotificationArea(): boolean {
        return this.get<boolean>('minimizeToNotificationArea');
    }

    public set minimizeToNotificationArea(v: boolean) {
        this.set('minimizeToNotificationArea', v);
    }

    // closeToNotificationArea
    public get closeToNotificationArea(): boolean {
        return this.get<boolean>('closeToNotificationArea');
    }

    public set closeToNotificationArea(v: boolean) {
        this.set('closeToNotificationArea', v);
    }

    // invertNotificationAreaIconColor
    public get invertNotificationAreaIconColor(): boolean {
        return this.get<boolean>('invertNotificationAreaIconColor');
    }

    public set invertNotificationAreaIconColor(v: boolean) {
        this.set('invertNotificationAreaIconColor', v);
    }

    // showArtistsPage
    public get showArtistsPage(): boolean {
        return this.get<boolean>('showArtistsPage');
    }

    public set showArtistsPage(v: boolean) {
        this.set('showArtistsPage', v);
    }

    // showGenresPage
    public get showGenresPage(): boolean {
        return this.get<boolean>('showGenresPage');
    }

    public set showGenresPage(v: boolean) {
        this.set('showGenresPage', v);
    }

    // showAlbumsPage
    public get showAlbumsPage(): boolean {
        return this.get<boolean>('showAlbumsPage');
    }

    public set showAlbumsPage(v: boolean) {
        this.set('showAlbumsPage', v);
    }

    // showTracksPage
    public get showTracksPage(): boolean {
        return this.get<boolean>('showTracksPage');
    }

    public set showTracksPage(v: boolean) {
        this.set('showTracksPage', v);
    }

    // showPlaylistsPage
    public get showPlaylistsPage(): boolean {
        return this.get<boolean>('showPlaylistsPage');
    }

    public set showPlaylistsPage(v: boolean) {
        this.set('showPlaylistsPage', v);
    }

    // showFoldersPage
    public get showFoldersPage(): boolean {
        return this.get<boolean>('showFoldersPage');
    }

    public set showFoldersPage(v: boolean) {
        this.set('showFoldersPage', v);
    }

    // showStreamingPage
    public get showStreamingPage(): boolean {
        return this.get<boolean>('showStreamingPage');
    }

    public set showStreamingPage(v: boolean) {
        this.set('showStreamingPage', v);
    }

    // streamingLeftPaneWidthPercent
    public get streamingLeftPaneWidthPercent(): number {
        return this.get<number>('streamingLeftPaneWidthPercent');
    }

    public set streamingLeftPaneWidthPercent(v: number) {
        this.set('streamingLeftPaneWidthPercent', v);
    }

    // streamingRightPaneWidthPercent
    public get streamingRightPaneWidthPercent(): number {
        return this.get<number>('streamingRightPaneWidthPercent');
    }

    public set streamingRightPaneWidthPercent(v: number) {
        this.set('streamingRightPaneWidthPercent', v);
    }

    // saveRatingToAudioFiles
    public get saveRatingToAudioFiles(): boolean {
        return this.get<boolean>('saveRatingToAudioFiles');
    }

    public set saveRatingToAudioFiles(v: boolean) {
        this.set('saveRatingToAudioFiles', v);
    }

    // showRating
    public get showRating(): boolean {
        return this.get<boolean>('showRating');
    }

    public set showRating(v: boolean) {
        this.set('showRating', v);
    }

    // tracksPageVisibleColumns
    public get tracksPageVisibleColumns(): string {
        return this.get<string>('tracksPageVisibleColumns');
    }

    public set tracksPageVisibleColumns(v: string) {
        this.set('tracksPageVisibleColumns', v);
    }

    // tracksPageColumnsOrder
    public get tracksPageColumnsOrder(): string {
        return this.get<string>('tracksPageColumnsOrder');
    }

    public set tracksPageColumnsOrder(v: string) {
        this.set('tracksPageColumnsOrder', v);
    }

    // lastFmApiKey
    public get lastFmApiKey(): string {
        return this.get<string>('lastFmApiKey');
    }

    public set lastFmApiKey(v: string) {
        this.set('lastFmApiKey', v);
    }

    // lastFmUsername
    public get lastFmUsername(): string {
        return this.get<string>('lastFmUsername');
    }

    public set lastFmUsername(v: string) {
        this.set('lastFmUsername', v);
    }

    // lastFmSessionKey
    public get lastFmSessionKey(): string {
        return this.get<string>('lastFmSessionKey');
    }

    public set lastFmSessionKey(v: string) {
        this.set('lastFmSessionKey', v);
    }

    // listenbrainzUsername
    public get listenbrainzUsername(): string {
        return this.get<string>('listenbrainzUsername');
    }

    public set listenbrainzUsername(v: string) {
        this.set('listenbrainzUsername', v);
    }

    // listenbrainzToken
    public get listenbrainzToken(): string {
        return this.get<string>('listenbrainzToken');
    }

    public set listenbrainzToken(v: string) {
        this.set('listenbrainzToken', v);
    }

    // showLove
    public get showLove(): boolean {
        return this.get<boolean>('showLove');
    }

    public set showLove(v: boolean) {
        this.set('showLove', v);
    }

    // createLovedSongsPlaylist
    public get createLovedSongsPlaylist(): boolean {
        return this.get<boolean>('createLovedSongsPlaylist');
    }

    public set createLovedSongsPlaylist(v: boolean) {
        this.set('createLovedSongsPlaylist', v);
    }

    // isLovedSongsPlaylistCreated
    public get isLovedSongsPlaylistCreated(): boolean {
        return this.get<boolean>('isLovedSongsPlaylistCreated');
    }

    public set isLovedSongsPlaylistCreated(v: boolean) {
        this.set('isLovedSongsPlaylistCreated', v);
    }

    // skipUnlovedTracks
    public get skipUnlovedTracks(): boolean {
        return this.get<boolean>('skipUnlovedTracks');
    }

    public set skipUnlovedTracks(v: boolean) {
        this.set('skipUnlovedTracks', v);
    }

    // showAlbumOnNowPlayingPage
    public get showAlbumOnNowPlayingPage(): boolean {
        const showAlbumOnNowPlayingPage: boolean | undefined = this.get<boolean | undefined>('showAlbumOnNowPlayingPage');

        // Backward compatibility for users who already had the old setting key.
        return showAlbumOnNowPlayingPage ?? this.get<boolean>('showAlbum');
    }

    public set showAlbumOnNowPlayingPage(v: boolean) {
        this.set('showAlbumOnNowPlayingPage', v);
    }

    // showYearOnNowPlayingPage
    public get showYearOnNowPlayingPage(): boolean {
        return this.get<boolean>('showYearOnNowPlayingPage') ?? true;
    }

    public set showYearOnNowPlayingPage(v: boolean) {
        this.set('showYearOnNowPlayingPage', v);
    }

    // downloadArtistInformation
    public get downloadArtistInformation(): boolean {
        return this.get<boolean>('downloadArtistInformation');
    }

    public set downloadArtistInformation(v: boolean) {
        this.set('downloadArtistInformation', v);
    }

    // downloadLyricsOnline
    public get downloadLyricsOnline(): boolean {
        return this.get<boolean>('downloadLyricsOnline');
    }

    public set downloadLyricsOnline(v: boolean) {
        this.set('downloadLyricsOnline', v);
    }

    // showWaveProgress
    public get showWaveProgress(): boolean {
        return this.get<boolean>('showWaveProgress') ?? true;
    }

    public set showWaveProgress(v: boolean) {
        this.set('showWaveProgress', v);
    }

    public get smoothPlaybackProgress(): boolean {
        return this.get<boolean>('smoothPlaybackProgress') ?? true;
    }

    public set smoothPlaybackProgress(v: boolean) {
        this.set('smoothPlaybackProgress', v);
    }

    // useThickSliders
    public get useThickSliders(): boolean {
        return this.get<boolean>('useThickSliders') ?? false;
    }

    public set useThickSliders(v: boolean) {
        this.set('useThickSliders', v);
    }

    // showAudioVisualizer
    public get showAudioVisualizer(): boolean {
        return this.get<boolean>('showAudioVisualizer');
    }

    public set showAudioVisualizer(v: boolean) {
        this.set('showAudioVisualizer', v);
    }

    // audioVisualizerStyle
    public get audioVisualizerStyle(): string {
        return this.get<string>('audioVisualizerStyle');
    }

    public set audioVisualizerStyle(v: string) {
        this.set('audioVisualizerStyle', v);
    }

    // nowPlayingVisualization
    public get nowPlayingVisualization(): string {
        return this.get<string>('nowPlayingVisualization');
    }

    public set nowPlayingVisualization(v: string) {
        this.set('nowPlayingVisualization', v);
    }

    // audioVisualizerFrameRate

    public get audioVisualizerFrameRate(): number {
        return this.get<number>('audioVisualizerFrameRate');
    }

    public set audioVisualizerFrameRate(v: number) {
        this.set('audioVisualizerFrameRate', v);
    }

    // keepPlaybackControlsVisibleOnNowPlayingPage
    public get keepPlaybackControlsVisibleOnNowPlayingPage(): boolean {
        return this.get<boolean>('keepPlaybackControlsVisibleOnNowPlayingPage');
    }

    public set keepPlaybackControlsVisibleOnNowPlayingPage(v: boolean) {
        this.set('keepPlaybackControlsVisibleOnNowPlayingPage', v);
    }

    // showStopButton
    public get showStopButton(): boolean {
        return this.get<boolean>('showStopButton');
    }

    public set showStopButton(v: boolean) {
        this.set('showStopButton', v);
    }

    // albumsDefinedByTitleAndArtist
    public get albumsDefinedByTitleAndArtist(): boolean {
        return this.get<boolean>('albumsDefinedByTitleAndArtist');
    }

    public set albumsDefinedByTitleAndArtist(v: boolean) {
        this.set('albumsDefinedByTitleAndArtist', v);
        this.setCachedAlbumKeyIndex();
    }

    // albumsDefinedByTitle
    public get albumsDefinedByTitle(): boolean {
        return this.get<boolean>('albumsDefinedByTitle');
    }

    public set albumsDefinedByTitle(v: boolean) {
        this.set('albumsDefinedByTitle', v);
        this.setCachedAlbumKeyIndex();
    }

    // albumsDefinedByFolders
    public get albumsDefinedByFolders(): boolean {
        return this.get<boolean>('albumsDefinedByFolders');
    }

    public set albumsDefinedByFolders(v: boolean) {
        this.set('albumsDefinedByFolders', v);
        this.setCachedAlbumKeyIndex();
    }

    // playbackControlsLoop
    public get playbackControlsLoop(): number {
        return this.get<number>('playbackControlsLoop');
    }

    public set playbackControlsLoop(v: number) {
        this.set('playbackControlsLoop', v);
    }

    // playbackControlsShuffle
    public get playbackControlsShuffle(): number {
        return this.get<number>('playbackControlsShuffle');
    }

    public set playbackControlsShuffle(v: number) {
        this.set('playbackControlsShuffle', v);
    }

    // rememberPlaybackStateAfterRestart
    public get rememberPlaybackStateAfterRestart(): boolean {
        return this.get<boolean>('rememberPlaybackStateAfterRestart');
    }

    public set rememberPlaybackStateAfterRestart(v: boolean) {
        this.set('rememberPlaybackStateAfterRestart', v);
    }

    // artistSplitSeparators
    public get artistSplitSeparators(): string {
        return this.get<string>('artistSplitSeparators');
    }

    public set artistSplitSeparators(v: string) {
        this.set('artistSplitSeparators', v);
    }

    // artistSplitExceptions
    public get artistSplitExceptions(): string {
        return this.get<string>('artistSplitExceptions');
    }

    public set artistSplitExceptions(v: string) {
        this.set('artistSplitExceptions', v);
    }

    public get sortPrefixes(): string {
        return this.get<string>('sortPrefixes') ?? this.get<string>('artistSortPrefixes') ?? '';
    }

    public set sortPrefixes(v: string) {
        this.set('sortPrefixes', v);
    }

    // pinnedArtists
    public get pinnedArtists(): string {
        return this.get<string>('pinnedArtists');
    }

    public set pinnedArtists(v: string) {
        this.set('pinnedArtists', v);
    }

    // playerType
    public get playerType(): string {
        return this.get<string>('playerType');
    }

    public set playerType(v: string) {
        this.set('playerType', v);
    }

    // fullPlayerPositionSizeMaximized
    public get fullPlayerPositionSizeMaximized(): string {
        return this.get<string>('fullPlayerPositionSizeMaximized');
    }

    public set fullPlayerPositionSizeMaximized(v: string) {
        this.set('fullPlayerPositionSizeMaximized', v);
    }

    // coverPlayerPosition
    public get coverPlayerPosition(): string {
        return this.get<string>('coverPlayerPosition');
    }

    public set coverPlayerPositionAndSize(v: string) {
        this.set('coverPlayerPosition', v);
    }

    // useGaplessPlayback
    public get useGaplessPlayback(): boolean {
        return this.get<boolean>('useGaplessPlayback');
    }
    public set useGaplessPlayback(v: boolean) {
        this.set('useGaplessPlayback', v);
    }

    // useCrossfade
    public get useCrossfade(): boolean {
        return this.get<boolean>('useCrossfade');
    }

    public set useCrossfade(v: boolean) {
        this.set('useCrossfade', v);
    }

    // crossfadeDuration
    public get crossfadeDuration(): number {
        return this.get<number>('crossfadeDuration');
    }

    public set crossfadeDuration(v: number) {
        this.set('crossfadeDuration', v);
    }

    // preferredAudioOutputDeviceId
    public get preferredAudioOutputDeviceId(): string {
        return this.get<string>('preferredAudioOutputDeviceId');
    }

    public set preferredAudioOutputDeviceId(v: string) {
        this.set('preferredAudioOutputDeviceId', v);
    }

    // audioEqualizerEnabled
    public get audioEqualizerEnabled(): boolean {
        return this.get<boolean>('audioEqualizerEnabled');
    }

    public set audioEqualizerEnabled(v: boolean) {
        this.set('audioEqualizerEnabled', v);
    }

    // audioEqualizerPreset
    public get audioEqualizerPreset(): string {
        return this.get<string>('audioEqualizerPreset');
    }

    public set audioEqualizerPreset(v: string) {
        this.set('audioEqualizerPreset', v);
    }

    // audioEqualizerGains
    public get audioEqualizerGains(): string {
        return this.get<string>('audioEqualizerGains');
    }

    public set audioEqualizerGains(v: string) {
        this.set('audioEqualizerGains', v);
    }

    // useReplayGainNormalization
    public get useReplayGainNormalization(): boolean {
        return this.get<boolean>('useReplayGainNormalization');
    }

    public set useReplayGainNormalization(v: boolean) {
        this.set('useReplayGainNormalization', v);
    }

    // replayGainMode
    public get replayGainMode(): string {
        return this.get<string>('replayGainMode');
    }

    public set replayGainMode(v: string) {
        this.set('replayGainMode', v);
    }

    // replayGainPreAmp
    public get replayGainPreAmp(): number {
        return this.get<number>('replayGainPreAmp');
    }

    public set replayGainPreAmp(v: number) {
        this.set('replayGainPreAmp', v);
    }

    // replayGainPreventClipping
    public get replayGainPreventClipping(): boolean {
        return this.get<boolean>('replayGainPreventClipping');
    }

    public set replayGainPreventClipping(v: boolean) {
        this.set('replayGainPreventClipping', v);
    }

    // logReplayGainAtTrackStart
    public get logReplayGainAtTrackStart(): boolean {
        return this.get<boolean>('logReplayGainAtTrackStart');
    }

    public set logReplayGainAtTrackStart(v: boolean) {
        this.set('logReplayGainAtTrackStart', v);
    }

    // jumpToPlayingSong
    public get jumpToPlayingSong(): boolean {
        return this.get<boolean>('jumpToPlayingSong');
    }

    public set jumpToPlayingSong(v: boolean) {
        this.set('jumpToPlayingSong', v);
    }

    // rememberScrollPosition
    public get rememberScrollPosition(): boolean {
        return this.get<boolean>('rememberScrollPosition');
    }

    public set rememberScrollPosition(v: boolean) {
        this.set('rememberScrollPosition', v);
    }

    // rememberScrollPositionAfterRestart
    public get rememberScrollPositionAfterRestart(): boolean {
        return this.get<boolean>('rememberScrollPositionAfterRestart');
    }

    public set rememberScrollPositionAfterRestart(v: boolean) {
        this.set('rememberScrollPositionAfterRestart', v);
    }

    // scrollPositions
    public get scrollPositions(): string {
        return this.get<string>('scrollPositions');
    }

    public set scrollPositions(v: string) {
        this.set('scrollPositions', v);
    }

    // showSquareImages
    public get showSquareImages(): boolean {
        return this.get<boolean>('showSquareImages');
    }

    public set showSquareImages(v: boolean) {
        this.set('showSquareImages', v);
    }

    // useCompactYearView
    public get useCompactYearView(): boolean {
        return this.get<boolean>('useCompactYearView');
    }

    public set useCompactYearView(v: boolean) {
        this.set('useCompactYearView', v);
    }

    // albumCoverSize
    public get albumCoverSize(): number {
        return this.get<number>('albumCoverSize');
    }

    public set albumCoverSize(v: number) {
        this.set('albumCoverSize', v);
    }

    // albumSpacing
    public get albumSpacing(): number {
        return this.get<number>('albumSpacing');
    }

    public set albumSpacing(v: number) {
        this.set('albumSpacing', v);
    }

    // playlistCoverSize
    public get playlistCoverSize(): number {
        return this.get<number>('playlistCoverSize');
    }

    public set playlistCoverSize(v: number) {
        this.set('playlistCoverSize', v);
    }

    // useCompactTrackListView
    public get useCompactTrackListView(): boolean {
        return this.get<boolean>('useCompactTrackListView');
    }

    public set useCompactTrackListView(v: boolean) {
        this.set('useCompactTrackListView', v);
    }

    // useCompactTotalDuration
    public get useCompactTotalDuration(): boolean {
        return this.get<boolean>('useCompactTotalDuration');
    }

    public set useCompactTotalDuration(v: boolean) {
        this.set('useCompactTotalDuration', v);
    }

    // showAlbumArtOnDockIcon
    public get showAlbumArtOnDockIcon(): boolean {
        return this.get<boolean>('showAlbumArtOnDockIcon');
    }

    public set showAlbumArtOnDockIcon(v: boolean) {
        this.set('showAlbumArtOnDockIcon', v);
    }

    // miniPlayerAlwaysOnTop
    public get miniPlayerAlwaysOnTop(): boolean {
        return this.get<boolean>('miniPlayerAlwaysOnTop');
    }

    public set miniPlayerAlwaysOnTop(v: boolean) {
        this.set('miniPlayerAlwaysOnTop', v);
    }

    // miniPlayerLockPosition
    public get miniPlayerLockPosition(): boolean {
        return this.get<boolean>('miniPlayerLockPosition');
    }

    public set miniPlayerLockPosition(v: boolean) {
        this.set('miniPlayerLockPosition', v);
    }

    // miniPlayerAlwaysShowSong
    public get miniPlayerAlwaysShowSong(): boolean {
        return this.get<boolean>('miniPlayerAlwaysShowSong');
    }

    public set miniPlayerAlwaysShowSong(v: boolean) {
        this.set('miniPlayerAlwaysShowSong', v);
    }

    // richLyricsFontSize
    public get richLyricsFontSize(): number {
        return this.get<number>('richLyricsFontSize');
    }

    public set richLyricsFontSize(v: number) {
        this.set('richLyricsFontSize', v);
    }

    // showRefreshNotificationAtStartup
    public get showRefreshNotificationAtStartup(): boolean {
        return this.get<boolean>('showRefreshNotificationAtStartup');
    }

    public set showRefreshNotificationAtStartup(v: boolean) {
        this.set('showRefreshNotificationAtStartup', v);
    }

    // playOnSingleClick
    public get playOnSingleClick(): boolean {
        return this.get<boolean>('playOnSingleClick');
    }

    public set playOnSingleClick(v: boolean) {
        this.set('playOnSingleClick', v);
    }

    // preservePitch
    public get preservePitch(): boolean {
        return this.get<boolean>('preservePitch') ?? false;
    }

    public set preservePitch(v: boolean) {
        this.set('preservePitch', v);
    }

    // albumBrowserViewType
    public get albumBrowserViewType(): number {
        return this.get<number>('albumBrowserViewType') ?? 2;
    }

    public set albumBrowserViewType(v: number) {
        this.set('albumBrowserViewType', v);
    }

    // albumBrowserLyricsBackgroundType
    public get albumBrowserLyricsBackgroundType(): string {
        const val = this.get<string>('albumBrowserLyricsBackgroundType');
        return val != undefined && val !== '' ? val : 'blurred';
    }

    public set albumBrowserLyricsBackgroundType(v: string) {
        this.set('albumBrowserLyricsBackgroundType', v);
    }

    // albumBrowserLyricsBlurAmount
    public get albumBrowserLyricsBlurAmount(): number {
        return this.get<number>('albumBrowserLyricsBlurAmount') ?? 50;
    }

    public set albumBrowserLyricsBlurAmount(v: number) {
        this.set('albumBrowserLyricsBlurAmount', v);
    }

    // miniPlayerShowLyrics
    public get miniPlayerShowLyrics(): boolean {
        return this.get<boolean>('miniPlayerShowLyrics') ?? true;
    }

    public set miniPlayerShowLyrics(v: boolean) {
        this.set('miniPlayerShowLyrics', v);
    }

    // miniPlayerLyricsBackgroundType
    public get miniPlayerLyricsBackgroundType(): string {
        const val = this.get<string>('miniPlayerLyricsBackgroundType');
        return val != undefined && val !== '' ? val : 'blurred';
    }

    public set miniPlayerLyricsBackgroundType(v: string) {
        this.set('miniPlayerLyricsBackgroundType', v);
    }

    // miniPlayerLyricsBlurAmount
    public get miniPlayerLyricsBlurAmount(): number {
        const val = this.get<number>('miniPlayerLyricsBlurAmount');
        return val !== undefined && val !== null ? val : 50;
    }

    public set miniPlayerLyricsBlurAmount(v: number) {
        this.set('miniPlayerLyricsBlurAmount', v);
    }
}
