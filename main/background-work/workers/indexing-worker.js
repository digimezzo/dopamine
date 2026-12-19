const { Ioc } = require('../ioc/ioc');
const log = require('electron-log');

async function performTaskAsync() {
    Ioc.registerAll();

    const indexer = Ioc.get('Indexer');
    const workerProxy = Ioc.get('WorkerProxy');
    const logger = Ioc.get('Logger');
    const fileAccess = Ioc.get('FileAccess');

    log.transports.file.resolvePath = () => fileAccess.combinePath([workerProxy.applicationDataDirectory(), 'logs', 'Dopamine.log']);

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
    }
}

performTaskAsync().then(() => {
    const workerProxy = Ioc.get('WorkerProxy');
    workerProxy.postMessage('Done');
});
