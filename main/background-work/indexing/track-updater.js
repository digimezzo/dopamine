const { UpdatingTracksMessage } = require('./messages/updating-tracks-message');
const { Timer } = require('../common/scheduling/timer');
const { MathUtils } = require('../common/utils/math-utils');

const batchSize = 100;

class TrackUpdater {
    constructor(trackRepository, trackVerifier, trackFiller, workerProxy, logger) {
        this.trackRepository = trackRepository;
        this.trackVerifier = trackVerifier;
        this.trackFiller = trackFiller;
        this.workerProxy = workerProxy;
        this.logger = logger;
    }

    async updateTracksThatAreOutOfDateAsync(forceUpdateExistingTracks = false) {
        const timer = new Timer();
        timer.start();

        try {
            const tracks = this.trackRepository.getAllTracks() ?? [];

            let numberOfUpdatedTracks = 0;
            const pending = [];

            const loggedPercentages = new Set();

            for (let i = 0; i < tracks.length; i++) {
                const track = tracks[i];
                try {
                    if (
                        forceUpdateExistingTracks ||
                        this.trackVerifier.doesTrackNeedIndexing(track) ||
                        this.trackVerifier.isTrackOutOfDate(track)
                    ) {
                        const filledTrack = await this.trackFiller.addFileMetadataToTrack(track, false);
                        pending.push(filledTrack);
                        numberOfUpdatedTracks++;

                        const percentageOfProcessedTracks = MathUtils.calculatePercentage(i + 1, tracks.length);

                        if (
                            (percentageOfProcessedTracks % 20 === 0 || percentageOfProcessedTracks === 100) &&
                            !loggedPercentages.has(percentageOfProcessedTracks)
                        ) {
                            this.logger.info(`Processed ${i + 1} tracks`, 'TrackUpdater', 'updateTracksThatAreOutOfDateAsync');
                            loggedPercentages.add(percentageOfProcessedTracks);
                        }

                        // Only send message once
                        if (numberOfUpdatedTracks === 1) {
                            this.workerProxy.postMessage(new UpdatingTracksMessage());
                        }
                    }
                } catch (e) {
                    this.logger.error(
                        e,
                        `A problem occurred while updating track with path='${track.path}'`,
                        'TrackUpdater',
                        'updateTracksThatAreOutOfDateAsync',
                    );
                }

                if (pending.length === batchSize) {
                    numberOfUpdatedTracks -= this.#saveTracks(pending.splice(0), 'updateTracksThatAreOutOfDateAsync');
                }
            }

            if (pending.length > 0) {
                numberOfUpdatedTracks -= this.#saveTracks(pending, 'updateTracksThatAreOutOfDateAsync');
            }

            timer.stop();

            this.logger.info(
                `Updated tracks: ${numberOfUpdatedTracks}. Time required: ${timer.getElapsedMilliseconds()} ms`,
                'TrackUpdater',
                'updateTracksThatAreOutOfDateAsync',
            );
        } catch (e) {
            timer.stop();

            this.logger.error(e, 'A problem occurred while updating tracks', 'TrackUpdater', 'updateTracksThatAreOutOfDateAsync');
        }
    }

    async reindexReplayGainForExistingTracks() {
        const timer = new Timer();
        timer.start();

        try {
            const tracks = this.trackRepository.getAllTracks() ?? [];
            let numberOfUpdatedTracks = 0;
            const pending = [];

            const loggedPercentages = new Set();

            for (let i = 0; i < tracks.length; i++) {
                const track = tracks[i];
                try {
                    const filledTrack = await this.trackFiller.addReplayGainMetadataToTrack(track);
                    pending.push(filledTrack);
                    numberOfUpdatedTracks++;

                    const percentageOfProcessedTracks = MathUtils.calculatePercentage(i + 1, tracks.length);

                    if (
                        (percentageOfProcessedTracks % 20 === 0 || percentageOfProcessedTracks === 100) &&
                        !loggedPercentages.has(percentageOfProcessedTracks)
                    ) {
                        this.logger.info(`Processed ${i + 1} tracks`, 'TrackUpdater', 'reindexReplayGainForExistingTracks');
                        loggedPercentages.add(percentageOfProcessedTracks);
                    }

                    if (numberOfUpdatedTracks === 1) {
                        this.workerProxy.postMessage(new UpdatingTracksMessage());
                    }
                } catch (e) {
                    this.logger.error(
                        e,
                        `A problem occurred while reindexing ReplayGain for track with path='${track.path}'`,
                        'TrackUpdater',
                        'reindexReplayGainForExistingTracks',
                    );
                }

                if (pending.length === batchSize) {
                    numberOfUpdatedTracks -= this.#saveTracks(pending.splice(0), 'reindexReplayGainForExistingTracks');
                }
            }

            if (pending.length > 0) {
                numberOfUpdatedTracks -= this.#saveTracks(pending, 'reindexReplayGainForExistingTracks');
            }

            timer.stop();

            this.logger.info(
                `Updated ReplayGain for tracks: ${numberOfUpdatedTracks}. Time required: ${timer.getElapsedMilliseconds()} ms`,
                'TrackUpdater',
                'reindexReplayGainForExistingTracks',
            );
        } catch (e) {
            timer.stop();

            this.logger.error(
                e,
                'A problem occurred while reindexing ReplayGain for existing tracks',
                'TrackUpdater',
                'reindexReplayGainForExistingTracks',
            );
        }
    }

    /** Returns the number of tracks which could not be saved. */
    #saveTracks(tracks, callerMethod) {
        try {
            const failures = this.trackRepository.updateTracks(tracks);

            for (const { track, error } of failures) {
                this.logger.error(error, `A problem occurred while saving track with path='${track.path}'`, 'TrackUpdater', callerMethod);
            }

            return failures.length;
        } catch (e) {
            this.logger.error(e, `A problem occurred while saving ${tracks.length} tracks`, 'TrackUpdater', callerMethod);

            return tracks.length;
        }
    }
}

exports.TrackUpdater = TrackUpdater;
