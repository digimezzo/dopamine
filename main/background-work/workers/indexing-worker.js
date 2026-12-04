const { Ioc } = require('../ioc/ioc');
const log = require('electron-log');
const path = require('path');

async function performTaskAsync() {
    Ioc.registerAll();

    const indexer = Ioc.get('Indexer');
    const workerProxy = Ioc.get('WorkerProxy');
    const logger = Ioc.get('Logger');

    log.transports.file.resolvePath = () => path.join(workerProxy.applicationDataDirectory(), 'logs', 'Dopamine.log');

    try {
        if (workerProxy.task() === 'outdated') {
            await indexer.indexCollectionIfOutdatedAsync();
        } else if (workerProxy.task() === 'always') {
            await indexer.indexCollectionAlwaysAsync();
        } else if (workerProxy.task() === 'replaygain') {
            await indexer.reindexReplayGainForExistingTracks();
        }
    } catch (e) {
        logger.error(e, 'Unexpected error', 'IndexingWorker', 'performTaskAsync');
    } finally {
        const trackFiller = Ioc.get('ParallelTrackFiller');
        const timing = trackFiller.getTimingSummary();
        if (timing) {
            logger.info(
                `Metadata workers: completed=${timing.completed}, perWorker=${timing.workerCounts.join(',')}, peakConcurrent=${timing.peakConcurrent}, totalWorkerTime=${timing.totalMilliseconds} ms, wallSpan=${timing.spanMilliseconds} ms`,
                'IndexingWorker',
                'performTaskAsync',
            );
        }
        await trackFiller.close();
    }
}

performTaskAsync().then(() => {
    const workerProxy = Ioc.get('WorkerProxy');
    workerProxy.postMessage('Done');
});
