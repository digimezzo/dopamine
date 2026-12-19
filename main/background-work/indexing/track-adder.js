const { Timer } = require('../common/scheduling/timer');
const { Track } = require('../data/entities/track');
const { AddingTracksMessage } = require('./messages/adding-tracks-message');
const { MathUtils } = require('../common/utils/math-utils');
const { performance } = require('perf_hooks');

class TrackAdder {
    constructor(removedTrackRepository, trackRepository, indexablePathFetcher, trackFiller, workerProxy, logger, trackImportWriter) {
        this.removedTrackRepository = removedTrackRepository;
        this.trackRepository = trackRepository;
        this.indexablePathFetcher = indexablePathFetcher;
        this.trackFiller = trackFiller;
        this.workerProxy = workerProxy;
        this.logger = logger;
        this.trackImportWriter = trackImportWriter;
    }

    async addTracksThatAreNotInTheDatabaseAsync() {
        const timer = new Timer();
        timer.start();

        try {
            const discoveryStarted = performance.now();
            const indexablePaths = await this.#getIndexablePathsAsync(this.workerProxy.skipRemovedFilesDuringRefresh());
            const discoveryMilliseconds = performance.now() - discoveryStarted;

            let numberOfAddedTracks = 0;
            let databaseMilliseconds = 0;

            const loggedPercentages = new Set();

            if (indexablePaths.length > 0) {
                const databaseStarted = performance.now();
                let writer;
                try {
                    writer = this.trackImportWriter.open();
                } finally {
                    databaseMilliseconds += performance.now() - databaseStarted;
                }

                try {
                    const pending = [];
                    const flush = () => {
                        const entries = pending.splice(0);
                        const started = performance.now();
                        let results;
                        try {
                            results = writer.writeBatch(entries);
                        } finally {
                            databaseMilliseconds += performance.now() - started;
                        }

                        for (const { entry, error } of results) {
                            if (error) {
                                this.logger.error(
                                    error,
                                    `A problem occurred while adding track with path='${entry.track.path}'`,
                                    'TrackAdder',
                                    'addTracksThatAreNotInTheDatabaseAsync',
                                );
                                continue;
                            }

                            numberOfAddedTracks++;
                            const percentageOfAddedTracks = Math.round((numberOfAddedTracks / indexablePaths.length) * 100);
                            const percentageOfProcessedTracks = MathUtils.calculatePercentage(entry.index + 1, indexablePaths.length);

                            if (
                                (percentageOfProcessedTracks % 20 === 0 || percentageOfProcessedTracks === 100) &&
                                !loggedPercentages.has(percentageOfProcessedTracks)
                            ) {
                                this.logger.info(
                                    `Processed ${entry.index + 1} tracks`,
                                    'TrackAdder',
                                    'addTracksThatAreNotInTheDatabaseAsync',
                                );
                                loggedPercentages.add(percentageOfProcessedTracks);
                            }

                            if (numberOfAddedTracks % 20 === 0 || percentageOfAddedTracks === 100) {
                                this.workerProxy.postMessage(new AddingTracksMessage(numberOfAddedTracks, percentageOfAddedTracks));
                            }
                        }
                    };

                    for (let index = 0; index < indexablePaths.length; index++) {
                        const indexablePath = indexablePaths[index];
                        const track = new Track(indexablePath.path);
                        try {
                            await this.trackFiller.addFileMetadataToTrack(track, false);
                        } catch (error) {
                            this.logger.error(
                                error,
                                `A problem occurred while adding track with path='${indexablePath.path}'`,
                                'TrackAdder',
                                'addTracksThatAreNotInTheDatabaseAsync',
                            );
                            continue;
                        }
                        pending.push({ track, folderId: indexablePath.folderId, index });
                        if (pending.length === 100) {
                            flush();
                        }
                    }
                    if (pending.length > 0) {
                        flush();
                    }
                } finally {
                    writer.close();
                }
            }

            timer.stop();

            this.logger.info(
                `Added tracks: ${numberOfAddedTracks}. Time required: ${timer.getElapsedMilliseconds()} ms. Discovery and comparison: ${Math.round(discoveryMilliseconds)} ms. Database inserts and lookups: ${Math.round(databaseMilliseconds)} ms`,
                'TrackAdder',
                'addTracksThatAreNotInTheDatabaseAsync',
            );
        } catch (e) {
            timer.stop();

            this.logger.error(e, 'A problem occurred while adding tracks', 'TrackAdder', 'addTracksThatAreNotInTheDatabaseAsync');
        }
    }

    async #getIndexablePathsAsync(skipRemovedFiles) {
        const indexablePaths = [];

        const allIndexablePaths = await this.indexablePathFetcher.getIndexablePathsForAllFoldersAsync();
        const pathKey = process.platform === 'win32' ? (path) => path.toLowerCase() : (path) => path;
        const trackPaths = new Set((this.trackRepository.getAllTracks() ?? []).map((x) => pathKey(x.path)));
        const removedTrackPaths = new Set((this.removedTrackRepository.getRemovedTracks() ?? []).map((x) => pathKey(x.path)));

        for (const indexablePath of allIndexablePaths) {
            const key = pathKey(indexablePath.path);
            const isTrackInDatabase = trackPaths.has(key);
            const isTrackThatWasPreviouslyRemoved = removedTrackPaths.has(key);
            const allowReAddingRemovedTracks = !skipRemovedFiles;
            const isTrackThatWasPreviouslyRemovedAndCanBeReAdded = isTrackThatWasPreviouslyRemoved && allowReAddingRemovedTracks;

            if (!isTrackInDatabase) {
                if (!isTrackThatWasPreviouslyRemoved || isTrackThatWasPreviouslyRemovedAndCanBeReAdded) {
                    indexablePaths.push(indexablePath);
                }
            }
        }

        return indexablePaths;
    }
}

exports.TrackAdder = TrackAdder;
