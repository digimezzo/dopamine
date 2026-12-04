const { parentPort } = require('worker_threads');
const { performance } = require('perf_hooks');
const path = require('path');
const log = require('electron-log');
const { Ioc } = require('../ioc/ioc');

Ioc.registerAll();
log.transports.file.resolvePath = () => path.join(Ioc.get('WorkerProxy').applicationDataDirectory(), 'logs', 'Dopamine.log');
const trackFiller = Ioc.get('TrackFiller');

parentPort.on('message', ({ track, fillOnlyEssentialMetadata, task }) => {
    const started = performance.now();
    try {
        let filledTrack;
        if (task === 'metadata') {
            filledTrack = trackFiller.addFileMetadataToTrack(track, fillOnlyEssentialMetadata);
        } else if (task === 'replaygain') {
            filledTrack = trackFiller.addReplayGainMetadataToTrack(track);
        } else {
            throw new Error(`Unknown metadata task: ${task}`);
        }
        parentPort.postMessage({ track: filledTrack, started, finished: performance.now() });
    } catch (error) {
        parentPort.postMessage({ error: error instanceof Error ? error.message : String(error), started, finished: performance.now() });
    }
});
