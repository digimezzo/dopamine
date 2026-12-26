const { Timer } = require('../common/scheduling/timer');
const { RefreshingMessage } = require('./messages/refreshing-message');
const { DismissMessage } = require('./messages/dismiss-message');

class TrackIndexer {
    constructor(trackAdder, trackUpdater, trackRemover, workerProxy, logger) {
        this.trackAdder = trackAdder;
        this.trackUpdater = trackUpdater;
        this.trackRemover = trackRemover;
        this.workerProxy = workerProxy;
        this.logger = logger;
    }

    async indexTracksAsync(forceUpdateExistingTracks = false) {
        this.logger.info('+++ STARTED INDEXING TRACKS +++', 'TrackIndexer', 'indexTracksAsync');

        const timer = new Timer();
        timer.start();

        this.workerProxy.postMessage(new RefreshingMessage());

        // Remove tracks
        await this.trackRemover.removeTracksThatDoNoNotBelongToFoldersAsync();
        await this.trackRemover.removeTracksThatAreNotFoundOnDiskAsync();
        await this.trackRemover.removeTracksInExcludedFoldersAsync();
        await this.trackRemover.removeFolderTracksForInexistingTracksAsync();

        // Update tracks
        await this.trackUpdater.updateTracksThatAreOutOfDateAsync(forceUpdateExistingTracks);

        // Add tracks
        await this.trackAdder.addTracksThatAreNotInTheDatabaseAsync();

        timer.stop();

        this.logger.info(
            `+++ FINISHED INDEXING TRACKS (Time required: ${timer.getElapsedMilliseconds()} ms) +++`,
            'TrackIndexer',
            'indexTracksAsync',
        );

        this.workerProxy.postMessage(new DismissMessage());
    }
}

exports.TrackIndexer = TrackIndexer;
