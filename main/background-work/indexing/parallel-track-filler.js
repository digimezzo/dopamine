const path = require('path');
const { Worker } = require('worker_threads');

class ParallelTrackFiller {
    constructor(applicationDataDirectory, concurrency = 4) {
        if (!Number.isInteger(concurrency) || concurrency < 1) {
            throw new RangeError('Metadata worker concurrency must be a positive integer');
        }
        this.applicationDataDirectory = applicationDataDirectory;
        this.concurrency = concurrency;
        this.workers = [];
        this.queue = [];
        this.failure = undefined;
        this.closing = false;
        this.intervals = [];
    }

    async addFileMetadataToTrack(track, fillOnlyEssentialMetadata) {
        const result = await this.#run({ track, fillOnlyEssentialMetadata, task: 'metadata' });
        Object.assign(track, result);
        return track;
    }

    async addReplayGainMetadataToTrack(track) {
        const result = await this.#run({ track, task: 'replaygain' });
        Object.assign(track, result);
        return track;
    }

    #run(job) {
        if (this.closing) {
            return Promise.reject(new Error('Metadata worker pool is closed'));
        }
        if (this.failure) {
            return Promise.reject(this.failure);
        }

        if (this.workers.length < this.concurrency && this.workers.every((state) => state.current)) {
            try {
                this.#startWorker();
            } catch (error) {
                this.#fail(error);
                return Promise.reject(error);
            }
        }

        return new Promise((resolve, reject) => {
            this.queue.push({ job, resolve, reject });
            this.#dispatch();
        });
    }

    #startWorker() {
        const worker = new Worker(path.join(__dirname, '../workers/metadata-worker.js'), {
            workerData: { arg: { applicationDataDirectory: this.applicationDataDirectory } },
        });
        const state = { worker, current: undefined, completed: 0 };
        this.workers.push(state);

        worker.on('message', (message) => {
            if (this.failure || this.closing) {
                return;
            }
            const current = state.current;
            state.current = undefined;
            state.completed++;
            this.intervals.push({ started: message.started, finished: message.finished });
            if (message.error) {
                current.reject(new Error(message.error));
            } else {
                current.resolve(message.track);
            }
            this.#dispatch();
        });
        worker.on('error', (error) => this.#fail(error));
        worker.on('exit', (code) => {
            if (!this.closing) {
                this.#fail(new Error(`Metadata worker exited unexpectedly with code ${code}`));
            }
        });
    }

    #dispatch() {
        if (this.failure || this.closing) {
            return;
        }

        for (const state of this.workers) {
            if (!state.current && this.queue.length > 0) {
                state.current = this.queue.shift();
                try {
                    state.worker.postMessage(state.current.job);
                } catch (error) {
                    this.#fail(error);
                    return;
                }
            }
        }
    }

    #fail(error) {
        if (this.failure) {
            return;
        }
        this.failure = error;
        for (const state of this.workers) {
            if (state.current) {
                state.current.reject(error);
                state.current = undefined;
            }
        }
        for (const pending of this.queue.splice(0)) {
            pending.reject(error);
        }
    }

    getTimingSummary() {
        if (this.intervals.length === 0) {
            return undefined;
        }

        const events = [];
        let total = 0;
        for (const { started, finished } of this.intervals) {
            total += finished - started;
            events.push({ time: started, change: 1 }, { time: finished, change: -1 });
        }
        events.sort((a, b) => a.time - b.time || a.change - b.change);

        let active = 0;
        let peak = 0;
        for (const event of events) {
            active += event.change;
            peak = Math.max(peak, active);
        }

        const span = events[events.length - 1].time - events[0].time;
        return {
            completed: this.intervals.length,
            workerCounts: this.workers.map((state) => state.completed),
            totalMilliseconds: Math.round(total),
            spanMilliseconds: Math.round(span),
            peakConcurrent: peak,
        };
    }

    async close() {
        this.closing = true;
        await Promise.all(this.workers.map((state) => state.worker.terminate()));
    }
}

exports.ParallelTrackFiller = ParallelTrackFiller;
