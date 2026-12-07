jest.mock('perf_hooks', () => ({ performance: { now: jest.fn() } }));

const { performance } = require('perf_hooks');
const { Track } = require('../data/entities/track');
const { TrackFiller } = require('./track-filler');

describe('TrackFiller indexing duration', () => {
    it('records elapsed time even when metadata reading fails', () => {
        const error = new Error('metadata failed');
        const logger = { error: jest.fn() };
        const filler = new TrackFiller(
            {
                create: () => {
                    throw error;
                },
            },
            null,
            null,
            null,
            null,
            null,
            null,
            logger,
        );
        const track = new Track('/music/bad.mp3');
        track.indexingDurationMilliseconds = 99;
        performance.now.mockReturnValueOnce(100).mockReturnValueOnce(112.5);

        filler.addFileMetadataToTrack(track, false);

        expect(track.indexingSuccess).toBe(0);
        expect(track.indexingFailureReason).toBe('metadata failed');
        expect(track.indexingDurationMilliseconds).toBe(12.5);
        expect(logger.error).toHaveBeenCalled();
    });
});
