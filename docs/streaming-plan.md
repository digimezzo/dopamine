# Streaming / radio implementation plan

Issue: https://github.com/digimezzo/dopamine/issues/4
Code checked at commit `01049225` (migrations only; the rest at `c1e1310`).

## How to resume (for a new session)
1. Read this file.
2. Take the first unchecked step. Do only that step.
3. Deliver it as a patch against the pushed feature branch (`feature/radio-streaming`).
4. Tick the step and update "Notes" in the same commit.

## Scope
First release: play radio stations (direct URL, `.pls`, `.m3u`), save them, show song titles, search Radio Browser.
Later: recording, podcasts, music servers. HLS (`.m3u8`) only if testing shows it is needed.

## Decisions (proposed, change before step 1 if needed)
- `RadioPlayer` does not implement `IAudioPlayer`.
- `RadioPlaybackService` handles stations. A small coordinator ensures only one of radio or tracks plays and tells the UI which is active.
- Radio has Play and Stop. No seeking, queue, shuffle, rating or play counts.
- Saved stations go in the database (`Migration16`; check the latest number again before step 6).
- A saved station keeps its source URL (for example the `.pls`), which is resolved again at play time.
- Screen: sources, stations, station details. Right pane collapsible.

## Steps
Each step is one commit that builds, passes lint and keeps existing playback working.

### A. Hear a station
- [x] 1. Playlist resolver: URL, `.pls` or `.m3u` to a list of stream URLs. Unit tests, including bad and empty files.
- [x] 2. Shared audio output class (context, equalizer, analyser, output device), used by `RadioPlayer` only.
- [x] 3. `RadioPlayer` with connecting, playing, stopped and failed states. Tries the next URL on failure. A newer play request cancels an older one.
- [x] 4. `RadioPlaybackService` and coordinator. Visualizer and volume follow the active player.
- [x] 5. Temporary way to paste a URL and play it.

Check: Radio Paradise plays (see the SomaFM note below); equalizer and visualizer react; starting a track stops radio and the reverse.

### B. Streaming screen
- [x] 6. Station entity, repository and migration, with tests.
- [x] 7. Streaming page in the sub menu, with a show/hide setting (follow `showFoldersPage`).
- [x] 8. Panes: My stations and Favorites, add, edit and remove. Remove the temporary input from step 5.
- [x] 9. Playback controls show station name and "Live".
- [x] 10. Media keys and system media info. Decide Discord and scrobbling behavior.

Check: stations survive a restart; switching pages does not stop playback.

### C. Song titles
- [x] 11. ICY metadata reader, separate from the player. Test where it should run (renderer or main process). Stations without metadata must still work.
- [x] 12. Show current and recent titles in the right pane. Show title and artist on Now playing and the playback bar, with the station name underneath. Split the raw title on the first " - "; if that fails, show it as it is.
- [x] 12b. Artist info and plain (not synced) lyrics for radio, only when the title could be split. Otherwise leave them off. No Discord presence or scrobbling.

Note: the reader may open a second connection to the stream. Check the extra bandwidth and whether titles drift from the audio.

### D. Discovery
- [x] 13. Radio Browser client: server lookup with fallback, a `Dopamine/<version>` user agent, click reporting.
- [x] 14. Browse source: search, genre, country and quality filters, paging, save to favorites.

### E. Finish
- [x] 15. Translations, offline and dead-stream messages, recently played.
- [ ] 16. Test on Windows, Linux and macOS, including output device switching and sleep/resume.

## Not yet verified
- Codec support per platform, especially AAC.

## Notes
- Step 1: `services/radio`. Playlists are recognized by the `.pls` or `.m3u` extension only; any other URL is treated as a stream. Nothing in the app uses it yet.
- Step 2: `AudioOutput` in `services/playback/audio-player`. Volume is not part of it: `RadioPlayer` sets it on its audio element, like the legacy player.
- Step 3: `RadioPlayer.playAsync` takes the resolved stream URLs. Checked in Electron under Linux: a cross-origin MP3 stream without CORS headers reaches the analyser with `webSecurity: false`. A stream which stalls without ending or erroring is not detected yet (handle in step 15).
- Step 4: `PlaybackCoordinator` pauses tracks for radio and stops radio when a track starts or resumes. Nothing calls `playStationAsync` yet. Play/pause controls, space bar and media keys still act on tracks, so they stop the radio (steps 9 and 10).
- Step 5: temporary input at the top of Settings, Behavior. Remove it, `playRadioUrlAsync`, `stopRadio` and `radioUrl` in step 8.
- SomaFM refuses streams under `npm start` (page served from localhost) but plays in a built app (`npm run electron:local`). Their terms (https://somafm.com/contact/tos.html) do not permit third-party clients: ship no SomaFM presets, artwork or now playing data, and do not scrobble it. Users can add their own URLs. Consider this for Radio Browser results (step 14).
- Step 6: table `RadioStation` (`Migration16`), `RadioStationRepository`. `SourceUrl` is unique. `data/entities/radio-station.ts` is the only station type. Nothing reads or writes stations yet.
- Step 7: page 6, `collection-streaming` component, `showStreamingPage` setting (on by default). The `streaming` key is in English in all language files.
- Step 8: `RadioStationService`, `CollectionStreamingComponent`, `RadioStationDialogComponent`. The temporary input of step 5 is gone. New strings are English in all language files. Recently played is not recorded yet (step 15).
- Step 9: controls and track information show the station in all playback bars. `appHiddenDuringRadio` hides progress, time, speed and cover art. Space bar and dock menu use `PlaybackCoordinator.togglePlaybackAsync`. Media keys and tray/thumbnail buttons still act on tracks (step 10).
- Step 9 follow-up: cover art shows the logo during radio and opens Now playing, which shows the station. Lyrics and artist info are unavailable for radio. The Visualization page follows the active source. Highlights is still about tracks.
- Step 10: media keys, system media info, dock and taskbar buttons go through `PlaybackCoordinator`. Previous and next do nothing during radio. No Discord presence and no scrobbling for radio.
- Step 11: `IcyMetadataReader` in `services/radio` runs in the renderer with Node's HTTP client (no CORS or IPC). `RadioPlaybackService` starts it while a station plays and exposes `title$`; titles are only logged so far. It uses a second connection, so a station with metadata costs twice the bandwidth (about 58 MB extra per hour at 128 kbps). Old SHOUTcast servers answering `ICY 200 OK` are rejected by Node: they play without titles, if Chromium can play them. Not checked against real stations yet: title drift and such old servers. A dropped title connection is not retried until the stream reconnects.
- Step 12: `RadioTitle` splits the raw title. `RadioPlaybackService` keeps the current title and up to 20 titles of the last played station, in memory only, and enters the Angular zone because titles come from Node. `PlaybackInformationComponent` covers all playback bars and Now playing. The right pane shows the titles. `recent-titles` is English in all language files. System media controls still show the station name only.
- Step 12b: the Lyrics and Artist pages are available for radio when the title has an artist (`PlaybackCoordinator.hasArtistPages`), and follow title changes. Lyrics are plain, online only (needs the download lyrics setting), and are neither cached nor saved. An open page stays open and empty for a title without an artist.
- Step 13: `RadioBrowserClient` in `services/radio` with `searchAsync` and `reportClickAsync`, over Node's HTTP client so the user agent can be set. Server names come from `all.api.radio-browser.info/json/servers`; `de1` and `fi1` are the fallback. Nothing uses it yet. Step 14: call `reportClickAsync` when a Radio Browser station is played (saved stations do not store its `stationuuid` yet), and decide about SomaFM results. Not tried against the real service.
- Step 14: Browse is a third source (`RadioBrowseListComponent`, `RadioBrowseService`). The search box searches by name; genre (100 most used tags), country and minimum bitrate filter; 50 per page. SomaFM results are hidden. Saved results keep their Radio Browser ID, and playing one reports a click. New strings are English in all language files.
- Step 15: Recently played is a fourth source (last 50). A station is recorded once it plays; unsaved ones get a row with `IsSaved` 0. A stream without progress for 15 seconds is reconnected. Offline has its own message. Radio strings are translated to nl, fr, de and es (machine translations, to be reviewed); other languages are still English. Returning online does not restart a failed station.
- Polish: `CollectionStreamingComponent` only holds the panes and the left list. Radio is in `collection-streaming/radio`: `RadioViewService` (shared state and actions), `RadioStationListComponent`, `RadioStationDetailsComponent` and `RadioBrowseListComponent`. Another type gets its own folder, its own group in the left list, and the page switches the middle and right panes.
- Polish: the Streaming page follows the collection screens (accent for counts and what is playing, 66px rows as in the artists list, compact details like the queue). `RadioStationRowComponent` is used by all station lists. `.subtitle` in `custom-classes.scss` is the shared style for groups within a page.
- Station logos: from the Radio Browser `favicon` field, stored in `ImageUrl`, shown by `RadioStationLogoComponent` (rows, details, cover art) with the Dopamine logo as fallback. Saved stations without one get it when they turn up in Browse. The Visualization page and system media controls don't use it yet.
