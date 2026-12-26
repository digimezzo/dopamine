# Collection indexing

This describes the current implementation, not a proposed optimization. Collection indexing synchronizes configured music folders with the local SQLite database, then maintains album and artist artwork. The implementation is split between the Angular renderer, the Electron main process, and a Node worker thread.

## Entry points and lifecycle

- On the normal startup path, [LoadingComponent](../src/app/ui/components/loading/loading.component.ts) waits two seconds and, if `refreshCollectionAutomatically` is enabled, requests an `outdated` refresh. The startup refresh notification is controlled separately by `showRefreshNotificationAtStartup`.
- The main menu, collection refresh screen, and configurable collection refresh shortcut (F5 by default) request an `always` refresh. Returning from settings invokes the options-changed check: changed folders request `always`; otherwise, a changed album grouping requests album artwork indexing only.
- The refresh screen can request a ReplayGain-only pass. Tag edits use a separate renderer path that updates the affected database tracks from supplied metadata, indexes album artwork, and updates the playback queue.
- [IndexingService](../src/app/services/indexing/indexing.service.ts) prevents overlapping indexing requests with `isIndexingCollection`. Requests while busy are ignored, not queued. It sends `task`, the application data directory, and `skipRemovedFilesDuringRefresh` to the main process. The async refresh methods start the worker but do not wait for the worker and artwork phases to finish.
- [main.ts](../main.ts) creates a worker for each request and forwards its messages and exit to the renderer. The [worker](../main/background-work/workers/indexing-worker.js) dispatches to `outdated`, `always`, or `replaygain`. Worker messages drive notifications; on worker exit the renderer runs offline album artwork then artist artwork indexing, except for ReplayGain, which refreshes playback queue tracks instead. Finally it clears the busy state and emits `indexingFinished$`, which collection views and other subscribers use to refresh. Missing album covers are looked up online asynchronously after the refresh is triggered, without a notification.

Worker exit is treated as completion regardless of exit code. The worker catches and logs unexpected task errors, and individual phases often log errors and continue; completion is therefore not a guarantee that every item was indexed successfully.

## Track refresh

The worker's [Indexer](../main/background-work/indexing/indexer.js) optionally checks freshness, then [TrackIndexer](../main/background-work/indexing/track-indexer.js) runs these phases in order:

1. **Remove:** delete tracks associated with folder records that no longer exist, delete tracks whose paths do not exist on disk, delete tracks inside excluded folders (without recording them in `RemovedTrack`), then delete `FolderTrack` rows whose tracks no longer exist. The missing-file check uses the stored path, not the discovery snapshot. Failures are logged by the remover.
2. **Update:** load all remaining tracks. `always` forces every track through metadata reading; otherwise, a track is updated if `NeedsIndexing` is missing, invalid, or `1`, its stored file size is zero or differs from disk, or its modification time differs from disk. Per-track errors are logged.
3. **Add:** walk configured folders again, compare discovered paths with all database paths and removed-track paths, and process new paths. If `skipRemovedFilesDuringRefresh` is enabled, paths in `RemovedTrack` are not re-added; otherwise they can be. For each candidate, metadata is filled, a `Track` is inserted, the track is looked up by path, and a `FolderTrack` association is inserted. Errors are logged per candidate.

Metadata filling runs serially in the indexing worker during the update and add phases.

The update phase and the ReplayGain-only task save filled tracks in transactions of up to 100 tracks. Metadata reads happen outside transactions. A track that cannot be saved is logged and does not affect the other tracks in the batch; a batch-level failure is logged, rolls back the batch and continues with the next one.

The add phase reuses one SQLite connection and prepared statements and commits batches of up to 100 filled tracks. Metadata reads happen outside transactions. A savepoint per track keeps an individual failure from leaving an unassociated track or rolling back other tracks in the batch; a batch-level failure rolls back the batch and stops the add phase. Progress is reported after each successful commit.

See [TrackRemover](../main/background-work/indexing/track-remover.js), [TrackUpdater](../main/background-work/indexing/track-updater.js), [TrackVerifier](../main/background-work/indexing/track-verifier.js), and [TrackAdder](../main/background-work/indexing/track-adder.js). The adder compares database and removed-track paths case-insensitively on Windows and exactly on other platforms. It does not merge existing duplicate records. Discovery concatenates results from configured folders rather than deduplicating them; overlapping folders can therefore produce duplicate candidates.

### Freshness gate

For `outdated`, [CollectionChecker](../main/background-work/indexing/collection-checker.js) scans all configured folders and starts a track refresh if any of these are true:

- The database has at least one track with `NeedsIndexing = 1`.
- The number of database tracks differs from the number of discovered indexable paths.
- The maximum stored `DateFileModified` is less than the maximum discovered modification time.

This is a coarse gate, not a per-file comparison: for example, a same-count replacement or a changed older file may not change the maximum. The disk maximum helper returns `0` for zero **or one** discovered path. A check error is logged and returns the initial `false` result. Even when the gate skips track refresh, worker exit still starts the renderer artwork phases.

### Discovery and metadata

[IndexablePathFetcher](../main/background-work/indexing/indexable-path-fetcher.js) visits existing configured folders sequentially. Directories listed in `ExcludedFolder` are not descended into; because the freshness gate and the add phase both use this fetcher, they apply the same exclusions. [DirectoryWalker](../main/background-work/indexing/directory-walker.js) recursively collects files; its [FileAccess](../main/background-work/common/io/file-access.js) reads each directory separately for files and directories and uses synchronous `lstat` calls. Symlinks are not treated as regular files or directories by these `lstat` checks. Extensions are matched case-insensitively against `.mp3`, `.mp4`, `.flac`, `.ogg`, `.m4a`, `.opus`, `.wav`, `.aif`, `.aiff`, `.aifc`, `.caf`, `.aac`, `.m4r`, and `.oga`. Each accepted path carries its folder ID and modification time, converted to .NET-style ticks. Walk and per-file errors are logged and can result in partial discovery.

[TrackFiller](../main/background-work/indexing/track-filler.js) reads tags and audio properties using [music-metadata](https://github.com/Borewit/music-metadata) through the shared [adapter](../main/metadata/music-metadata-adapter.js), fills file and track fields, generates album keys (album and album artists, album alone, or containing folder), and records filesystem timestamps. Track and ReplayGain indexing skip embedded picture data; album artwork indexing still reads it separately. ReplayGain indexing also skips duration analysis. A nonzero file rating replaces the stored rating; zero does not. A successful full fill sets `NeedsIndexing = 0`, `NeedsAlbumArtworkIndexing = 1`, and `IndexingSuccess = 1`. A failure is logged and recorded in `IndexingSuccess` and `IndexingFailureReason`; the caller still attempts to persist the returned track. Full updates also assign a new `DateLastSynced`, and assign `DateAdded` only when the track does not have one yet.

The ReplayGain-only task loads all tracks, reads metadata for each, writes the four ReplayGain values and indexing status, and saves the tracks in batches. It does not run discovery, removal, or artwork indexing.

## Artwork

Artwork work runs in the renderer after worker exit, not inside the track worker:

- [AlbumArtworkIndexer](../src/app/services/indexing/album-artwork-indexer.ts) removes database artwork with no matching tracks and non-manual artwork for albums marked for reindexing, adds offline artwork for eligible album keys, then removes unreferenced files from `Cache/CoverArt` under the application data directory. Grouping uses the selected album key. For each eligible album, the adder queries a track, reads its metadata again, and tries embedded then external artwork. If neither exists and `downloadMissingAlbumCovers` is enabled, it queues the metadata for [OnlineAlbumArtworkIndexer](../src/app/services/indexing/online-album-artwork-indexer.ts), which starts serial online lookups after indexing completion and publishes individual saved-cover updates without a collection reload or notification. A new indexing pass or grouping/folder change cancels pending work; the current request finishes, no further requests start for that album, and any stale result is discarded before the next pass starts. An ongoing cache write finishes and its discarded file is removed. Conditional transactional insertion protects existing covers and removed albums, but an in-flight lookup can add artwork after a manual removal. Lookup errors are logged. Manual covers are normally protected. Explicit artwork-only refresh can mark all or missing-cover tracks and optionally clear manual flags.
- [ArtistArtworkIndexer](../src/app/services/indexing/artist-artwork-indexer.ts) returns immediately when `downloadArtistImages` is disabled, independently of the `showArtistImages` display setting. Otherwise it generates missing artist keys, removes orphaned entries, fetches artwork for artists without entries, and removes unreferenced files from `Cache/ArtistArt`. Lookups are sequential and can use Last.fm, MusicBrainz, and Fanart. Explicit refreshes are available when downloading is enabled and can target missing or all artist artwork and optionally clear manual flags.

Album artwork selection and flag updates have details worth preserving when investigating behavior: [getLastModifiedTrackForAlbumKeyAsync](../src/app/data/repositories/track-repository.ts) currently selects a matching track without an `ORDER BY`, despite its name; `disableNeedsAlbumArtworkIndexing` updates by the primary `AlbumKey`, even when another grouping key was selected. Failed or unavailable artwork can leave work for a later pass.

## Performance investigation

No performance measurements or bottleneck rankings are implied here. Likely costs to measure include:

- The `outdated` path walks the library once for the gate and again when adding if a refresh is needed. A forced refresh walks once in the add phase. Each directory is read twice and entries are synchronously inspected twice, followed by a synchronous modification-time stat for each supported file.
- Removal and update each load all tracks and perform synchronous filesystem checks; a forced update also parses every track's tags. Full metadata filling performs multiple filesystem stats. Track indexing skips embedded picture data.
- The adder materializes sets of database and removed-track paths for comparison with discovered paths. Each added track performs an insert, lookup, and association insert in a short batch transaction. Updates create one SQLite connection and prepared statement per batch. Other worker repository methods still create them per call.
- Album artwork can reread metadata and perform image processing and disk operations; optional online requests run serially after indexing completion. Artist artwork may make multiple network requests per artist before completion. Cache cleanup also scans and compares file IDs against arrays.

For a reproducible baseline, record library size, directory count, supported file count, album/artist counts, storage type, artwork settings, network conditions, and whether caches are warm. Measure separately: unchanged startup (`outdated` gate only), startup with changes (gate plus full track phases), forced refresh, initial import, and artwork-heavy runs. Include wall-clock time through `indexingFinished$`, not just worker time; compare local and network storage where relevant.

The worker writes to `logs/Dopamine.log` under the application data directory. Logs include total track-indexing time, remove/update/add phase timings and counts, the add phase's discovery/comparison and database insert/lookup times, and renderer album/artist artwork total timings; the freshness scan has no dedicated elapsed-time log. Some notification paths intentionally sleep one second before starting the worker, so separate this delay from actual indexing work. Inspect error logs and resulting database counts as well as time: partial scans or failed metadata reads can make a run appear faster.

Offline album artwork addition logs aggregate times for track lookup, metadata loading, embedded and external artwork lookup, cache resizing/writing, and database writes, plus candidate and outcome counts. Its online lookup fields remain zero because online work is deferred. The separate online lookup log reports candidate count, elapsed time and cancellation. Times are elapsed wall time and include waits; cache time includes image conversion and disk writing. The offline addition total also includes candidate selection, notifications and other overhead, so it need not equal the sum of the individual timings. Lookup helpers can log and absorb errors, which may be counted as missing artwork; consult the error log too.

Relevant focused tests are alongside the implementation, including `main/background-work/indexing/*.spec.js` and `src/app/services/indexing/*.spec.ts`. They exercise individual components with mocks; use representative real libraries and verify resulting tracks, folder associations, metadata, artwork, and user-maintained data when evaluating performance changes.
