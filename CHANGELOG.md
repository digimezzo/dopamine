# Dopamine change log

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [3.1.0] - 2027-01-01

### Added

- Streaming of radio stations 
- 32 bit ALAC support and better handling of damaged ALAC frames (Thank you @Jasco4)
- AIFF, AAC, M4R, CAF and OGA support (Thank you @Jasco4)
- MIDI support
- Interactive scrollable rich lyrics, embedded timed lyrics, album browser lyrics view, and mini player lyrics overlay (Thank you @ProfBackend)
- Support for BMP playlist images (Thank you @Jasco4)
- "Preserve pitch" option in the playback speed menu. It is off by default, so the pitch now changes with the playback speed unless you turn it on. It is not available with gapless playback.
- Back-up and restore of playcount and skipcount
- Exclude subfolders from your collection
- Sort albums by total duration, shortest first
- Sort Albums by Folder (Thank you @Miles401)
- Save ratings to OGG, OPUS and FLAC files
- Remember scroll positions after a restart
- Skip unloved tracks
- Play next
- UI zoom (for users on 4K displays)
- Airy theme (Thank you @vp1981-lab)
- Wikipedia as an extra artist biography source as Last.fm became a paid subscription
- New visualization page on now playing screen
- Lyrics editing to "Edit song" dialog
- Pressing delete button on keyboard allows deleting from queue
- Keyboard shortcuts for previous and next song (Ctrl/Cmd + Left and Ctrl/Cmd + Right by default)
- Sort Albums by recent activity, which combines recently added and recently played albums
- Album spacing can be reduced from the album size popup

### Changed

- Refreshing the collection is faster when many songs need updating (Thank you @Jasco4)
- Updated the Russian translation (Thank you @MedicalJewel105)
- Updated the Swedish translation (Thank you Max)
- Updated the Vietnamese translation (Thank you @honhatduy)
- The notification bar is now a toast
- Playback queue can be pinned and allows dropping files from the operating system
- Last.fm made its API a paid feature on December 1st, 2026, so downloading artist information and album covers from Last.fm now requires your own API key. If you have Last.fm Pro, you can add it under the online settings. Scrobbling still works without a key.
- Improve the security and reliability of Last.fm and ListenBrainz scrobbling (Thank you @Jasco4)
- Love is now enabled by default and a "Loved songs" playlists is created by default when loving the first song (this behaviour can be disabled in the settings)
- The artists, genres and playlist folders panes can be made narrower

### Fixed

- Numeric-looking names and rule values are converted to numbers when a smart playlist is read (Thank you @vefose)
- Edited tags are shown in the collection even if they could not be saved to the file (Thank you @Jasco4)
- Songs with a % in their file name cannot be played (Thank you @Jasco4)
- Memory leak caused by Now playing and Highlights screens (Thank you @Jasco4)
- Queue restarts endlessly when an empty audio file is played (Thank you @Jasco4)
- Artists disappear when their name matches part of another artist name containing a slash, such as AC/DC (Thank you @vefose)
- Crash when a genre, artist or album name contains a hidden null character (Thank you @Jasco4)
- Songs are missing from playlists that use relative paths or a non-UTF-8 text encoding (Thank you @Jasco4)
- Unavailable songs, such as those on an unplugged drive, are lost when a playlist is edited (Thank you @Jasco4)
- FLAC files with invalid embedded cover art cannot be played (Thank you @Jasco4)
- Media keys don't work when nothing is playing but there are songs in the queue (Thank you @Jasco4)
- The "Jump to playing song" button does nothing when the song is in another folder than the one shown (Thank you @Jasco4)
- Deleting a playlist folder also deletes other files in it, such as songs (Thank you @Jasco4)
- Playlist images are lost when editing a playlist, or are not shown (Thank you @Jasco4)
- Gapless playback has audible gaps between songs (Thank you @Jasco4)
- Uninstalling on Windows leaves behind files and file associations (Thank you @Jasco4)
- Playback continues on another audio device when the one in use, such as headphones, disconnects (Thank you @Jasco4)
- Playback stops when a song can't be played, instead of skipping to the next one (Thank you @Jasco4)
- Some damaged MP3 files stop playing partway through (Thank you @Jasco4)
- Covers which aren't square are stretched (Thank you @Jasco4)
- The system media controls can keep showing the previous song's cover (Thank you @Jasco4)
- The date a song was added is reset when its file is updated or its information is re-read (Thank you @Jasco4)
- Installing on Windows into a folder with other files can cause them to be deleted on update or uninstall (Thank you @Jasco4)
eat
- Corrupt embedded covers cannot be displayed
- Playback freezes with specific Flac files
- A seemingly random cover is assigned to songs without cover
- Artist names are split incorrectly when one artist split exception is part of another (Thank you @vefose)
- iTunes data and repeated texts are shown the comment field (Thank you @Claniel)
- Artists with a slash in their name, such as AC/DC, are split when saving a song with an ID3v2.3 tag (Thank you @Claniel)
- Rating or Loving on Single-Click Playback Plays Song
- Renaming a playlist to the name of another playlist replaces that playlist without any warning, and its songs are gone. (Thank you @PidgeonLover69)

## [3.0.14] - 2026-12-23

### Added

- Setting that allows scrobbling songs that are shorter than 30 seconds
- ALAC support
- Button on the lyrics screen to switch between synced lyrics and full text

### Changed

- Timed lyrics are now always shown synced, so the "Show rich lyrics" setting has been removed

### Fixed

- Translations are not sorted alphabetically
- Translation updates are not visible when custom translation is available
- Sidebars don't have a minimum and maximum limit for their width
- Search bar is not themed on Now playing and Highlights screens
- Crash when trying to play a song from the Songs screen
- Plain lyrics are as large as the highlighted line of synced lyrics
- LRC and SRT lyrics files are ignored when rich lyrics are disabled
- Timestamps in embedded and online lyrics are not always used to sync lyrics
- Gapless and crossfade toggles could be enabled together while only crossfade was enabled anyway

## [3.0.13] - 2026-12-20

### Added

- Downloaded lyrics are now cached to disk to avoid downloading again
- It is now possible to pin artists to the top of the artist list (Thank you @JeongJongMun)
- The progress bar now flows more smoothly
- LRCLIB synced lyrics provider with .lrc caching (Thank you @dbqp01)
- Replace discord-rpc with native IPC client (Thank you @dbqp01)
- Settings screen to configure keyboard shortcuts
- Pressing arrow keys skips song 10 seconds forward or backward
- Click or double-click on tray icon in Windows shows the main window

### Changed

- Massive indexing speed improvements
- Replaced TagLib with music-metadata for reading and editing audio metadata
- Artist lookups on MusicBrainz now use musicbrainz-api, which keeps to the MusicBrainz rate limits
- Improved downloading of album covers from Last.fm (Thank you @dbqp01)
- Updated the Italian translation (Thank you @413Michele)
- Updated the Simplified Chinese translation (Thank you @jeremyooh)
- Updated the Vietnamese translation (Thank you @honhatduy)

### Fixed

- Smart playlist text rules now correctly match values with uppercase accented letters (Thank you @vefose)
- Multiple critical security vulnerabilities
- Duplicate tracks caused by differences in file path capitalization on Windows
- Out of order timed lyrics are not shown chronologically
- Some Album Images not displaying

## [3.0.12] - 2026-11-07

### Added

- Slider to resize album covers in the list of albums
- Support for WebP album covers
- Synced lyrics support for Windhawk's Desktop Audio Visualizer Plus
- Support for the Turkish alphabet in the list of artists
- Audio device output settings
- Skipping of prefixes in the artists screen has been re-added, but this time it's configurable.
- It is now possible to create and use your own translations
- Flatpak installation via FlatPark (Thank you @jing2uo)
- Option to start playing songs with single click

### Changed

- Updated the German translation (Thank you @mgfirewater)
- Updated the Portuguese (Brazil) translation (Thank you @henrique-coder)
- Updated the Turkish translation (Thank you @mertssmnoglu)

### Fixed

- Wave progress bar glitches
- Album cover shown even though a file does not have any
- Artists tab doesn't filter the albums when artist splitting is disabled
- Metadata (Album, Year, Cover) is sometimes not displayed in the showcase view
- Last.fm "Now Playing" expires prematurely (Thank you @jonson-zero)
- Memory leak in the audio player, causing glitches that worsen over long playback sessions. (Thank you @ThatOnePersonCalledAnon)
- Accented lyrics lookups (Thank you @dbqp01)
- Star ratings of loved songs are not backed up or restored correctly
- Memory leak on Linux causing a rogue Dopamine process to remain alive even after closing
- Drop shadows on now playing pictures have banding and look ugly

## [3.0.11] - 2026-09-25

### Added

- Added optional wave progress bar
- Ctrl+F now selects all text in the search box for quick replacement
- Added optional Stop button (Hidden by default, but can be enabled in the settings.)
- Scroll position is now remembered when switching screens
- Added buttons to the playback queue to clear the queue and to add the queued songs to a playlist
- Added album release date to album image tooltips and optionally on the nog playing page
- Added a playback speed control (Thank you @henryshuen)

### Changed

- Updated the Simplified Chinese translation (Thank you @jeremyooh)
- Updated the Vietnamese translation (Thank you @honhatduy)

### Fixed

- Adding artist image doesn't always work
- Crash when displaying rich lyrics of songs with a lot of artists
- On KDE, Dopamine appears under "Lost & Found" in the application menu instead of "Multimedia" (Thank you @adem4ik).
- Failure to index files with malformed TXXX frames

## [3.0.10] - 2026-08-28

### Changed

- Improved the equalizer design
- Updated the German translation (Thank you @mgfirewater)
- Updated the Russian translation (Thank you @adem4ik)

### Fixed

- Empty strings in Equalizer with incomplete language packs
- When sorting large playlists, songs sometimes still move back to their original position.
- Mini player has incorrect size on macOS
- Window restore issues on macOS and GNU/Linux (Wayland)

## [3.0.9] - 2026-08-19

### Added

- Added an equalizer
- Added a clear selection button on artists, genres, albums, playlist folders and playlists screens.
- Added an option to show a more compact total duration in songs lists

### Changed

- Updated the Portuguese (Brazil) translation

### Fixed

- Crash on startup when failing to get the system color when "Follow system color" is enabled
- Snap version does not start on the first launch
- Artists whose names start with accented letters (e.g. Ş, Ü) incorrectly grouped under # instead of their base letter in the artists list
- Tracks of multi-disc albums were grouped by disc number across albums instead of being listed per album
- When sorting large playlists, songs sometimes move back to their original position.
- Newline character not processed correctly on some lyrics

## [3.0.8] - 2026-08-05

### Added

- Pressing a letter on the keyboard, scrolls to the pressed letter on artists and genres screens and selects all artists and genres starting with that letter focussing on albums for those artists or genres
- Added option to show artist image as background (Thank you @FranzDeschler)
- Added option to edit artist images (Thank you @FranzDeschler)

## Changed

- Improved rating and love backup
- Updated the Bulgarian translation (Thank you @kukata)
- Updated the Simplified Chinese translation (Thank you @jeremyooh)
- Updated the Portuguese translation (Thank you @Blackspirits)
- Updated the Vietnamese translation (Thank you @honhatduy)

### Fixed

- Scroll issues on the playlists screen when using compact songs list
- "Show in Folder" in Snap version does not work for directories outside of /home (Thank you @mvanhorn)
- Snap package is broken

## [3.0.7] - 2026-07-03

### Added

- Added automatic rating and love backup for situations where the database needs to be reset
- Added a search field on the queue screens
- Added possibility to download and show artist images in the list of artists (Thank you @FranzDeschler)
- Added BPM filter to smart playlists
- Added Kadbury theme (Thank you @kkdeep)
- Added a button to jump to the playing song on each songs list
- Added option to show a more compact song list
- Added ListenBrainz scrobbling (Thank you @ugokitakunai)

### Fixed

- ReplayGain issues
- Double-clicking next to an artists group letter causes a crash
- Album shuffle button in Genres tab shuffles globally instead of within the genre (Thank you @UrielJaloto)
- Lyrics are too small and sizing doesn't work when there are no smart lyrics
- Window is outside of the screen when external display is disconnected

## [3.0.6] - 2026-06-13

### Fixed

- Manually edited album covers are overwritten on the next collection refresh
- Fixed AppImage package not working on modern GNU/Linux distributions
- Deleting song from playlist sometimes fails
- Playback controls only work when clicking on upper half of the buttons
- It's unclear that files must be tagged with an external ReplayGain scanner (for example rsgain) before normalization can take effect.
- Change to Artist or Album tags is not reflected in the song list view nor in the Now Playing information
- ReplayGain issues
- Smart playlist filters ignore text containing accents or other special characters
- Some MP3 files trigger an "MPEG header not found" error due to a too-narrow initial MPEG header scan range

### Changed

- Updated the Vietnamese translation

## [3.0.5] - 2026-05-31

### Added

- Added an Adwaita theme, because GNU/Linux deserves some love.
- Added Windows taskbar media controls accessible by hovering over the app icon in the taskbar
- Added a "Refresh now" button to the main menu
- Added ReplayGain support
- Added option to show album name on the now playing page
- Added possibility to edit the album cover

### Changed

- Discord Rich Presence says "Listening to" instead of "Playing"
- Improved scaling of different parts of the user interface
- Updated the Czech translation
- Updated the German translation
- Updated the Hebrew translation
- Updated the Russian translation
- Updated the Vietnamese translation

### Fixed

- Saving a rating to an MP3 file could create an ID3v1 tag, causing genres to be stored and displayed as their numeric ID3v1 code (e.g. "Eurodance" becoming "54")
- It is not possible to edit songs from the Songs screen
- There is no scroll bar in the smart playlist editor
- Loop one does not work correctly when using gapless or crossfading playback
- When exiting Dopamine, the Discord status doesn't disappear.
- It's not always clear when Dopamine is refreshing the collection

## [3.0.4] - 2026-04-08

### Added

- Added ability to enlarge the cover image on the Now playing screen
- Clicking the visualization switches it between the available styles
- Added karaoke-style SRT lyrics support (Thank you Friendlygamemaker!)

### Changed

- Updated the Portuguese (brazilian) translation
- Updated the Swedish translation

### Fixed

- Delete button is not visible when folder is not selected in "Manage collection" screen
- Window size increases when dragging
- Attempting to delete a song from a smart playlist, breaks the playlist.
- Deleting of a song from a playlist while filtering via search, removes most of the files from the playlist.
- Playback progress bar does not react to touch input
- The cover image on the Now playing screen has glitches
- Browsing folders on a NAS gets stuck in an infinite loop
- Follow the system color does not work on GNU/Linux

## [3.0.3] - 2026-03-30

### Added

- Added shuffle option to the artist, genre and album context menus.
- Added shuffle all on artist, genre, album and songs screens.
- Added crossfade
- Added smart playlists
- Added Catppuccin and Dracula themes (Thank you BlackSpirits!)
- Added "Always on top" and "Lock position" options to the mini player context menu

### Changed

- Updated the Croatian translation
- Updated the German translation
- Updated the Italian translation
- Updated the Portuguese (brazilian) translation
- Updated the Portuguese (Portugal) translation
- Updated the Simplified Chinese translation
- Updated the Spanish translation
- Updated the Vietnamese translation

### Fixed

- Genres which are starting with numbers are incorrectly detected
- Play and skip count are not updated when collection songs are played from playlists
- Flac rating is lost after editing tags
- Dopamine window doesn't show when clicking on pinned Taskbar icon in Windows
- Error when deleting songs that are on a network drive
- The titlebar is only draggable in empty spots

## [3.0.2] - 2026-01-17

### Added

- Added a Highlights screen showing your most played albums
- Added Composers, Conductor and BPM to tag editor.

### Changed

- Updated the Turkish translation
- Updated the Vietnamese translation

### Fixed

- Fixed a crash that occurred when playing a song from the playback queue
- Fixed some album view issues
- Fixed an issue causing the wrong song to play when started from the Operating System

## [3.0.1] - 2025-12-19

### Added

- Added half-star rating support, expanding the song rating scale to a range of 0–10.
- Added song sorting options on the 'Folders' screen
- Added a button to toggle between the default expanded album view and Dopamine 2's compact album view
- Added the removable-media plug to the Snap configuration, allowing the Snap version of Dopamine to access /media.

### Changed

- Updated the Kurdish translation
- Updated the Russian translation
- Updated the Spanish translation
- Updated the Swedish translation
- Updated the Vietnamese translation

### Fixed

- m3u8 playlists are not recognized
- Ratings are not read from files
- Developer console opens when pressing F12
- Crash when trying to play a deleted file
- Song length in right sidebar displays double the time of the real length
- Some issues with fetching of lyrics
- Folders context menu opens too much the left on the Folders screen
- Crash when the user has no Music directory
- Crash when trying to play ALAC M4A file. Those are not supported. Instead of a crash, the user is now informed why the file doesn't play.
- Crash when starting files from the operating system's file browser
- Issue where the Edit song dialog replaces '/' by ';' for artists containing a '/' in their name
- GNU/Linux Snap issue that caused file dialog text to appear as squares instead of readable characters

## [3.0.0] - 2025-11-06

First release!

Highlights:

- Multi-platform support - Dopamine now runs seamlessly on Windows, GNU/Linux, and macOS.
- Playlist folders - Organize your playlists into folders for better structure and easier navigation.
- Gapless playback - Enjoy smooth, uninterrupted transitions between tracks.
- Logarithmic volume control - Experience more natural and precise volume adjustments.
- Artist splitting - Automatically split multiple artists using customizable separators (e.g., “ft.”, “feat.”).
- Album grouping options - Choose how albums are defined and displayed for greater control over your library organization.
- Last.fm integration - Scrobble your music and download artist information directly from Last.fm.
- Lyrics support - Display offline or online lyrics while listening to your favorite songs.
- Discord integration - Show your currently playing track on Discord in real time.
