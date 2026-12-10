const { loadEsm } = require('load-esm');
const { readMetadata } = require('./music-metadata-adapter');
const { FileMetadataFactory } = require('../background-work/indexing/file-metadata.factory');
const { TrackFiller } = require('../background-work/indexing/track-filler');
const { TrackFieldCreator } = require('../background-work/indexing/track-field-creator');

jest.mock('load-esm', () => ({ loadEsm: jest.fn() }));

describe('metadata read policies', () => {
    let parseFile;

    beforeEach(() => {
        jest.resetAllMocks();
        parseFile = jest.fn().mockResolvedValue({ common: {}, format: {}, native: {} });
        loadEsm.mockResolvedValue({ parseFile });
    });

    it('keeps the extended tags it knows, skipping empty ones', async () => {
        parseFile.mockResolvedValue({
            common: {
                mbRecordingId: 'recording-id',
                mbArtistId: ['artist-1', 'artist-2'],
                isrcs: ['GBCEL1200431'],
                releaseType: ['album'],
                barcode: '',
                writers: [],
                mbTrmId: 'not-kept',
            },
            format: { duration: 180 },
            native: {},
        });
        const metadata = await readMetadata('track.flac');
        expect(metadata.extendedTags).toEqual({
            mbRecordingId: 'recording-id',
            mbArtistId: ['artist-1', 'artist-2'],
            isrcs: ['GBCEL1200431'],
            releaseType: ['album'],
        });
    });

    it('does not analyse the audio when the headers provide a duration', async () => {
        parseFile.mockResolvedValue({ common: {}, format: { duration: 180, bitrate: 171408.17 }, native: {} });
        const metadata = await readMetadata('track.mp3');
        expect(parseFile.mock.calls).toEqual([['track.mp3', { duration: false }]]);
        expect(metadata.durationInMilliseconds).toBe(180000);
        expect(metadata.bitRate).toBe(171);
    });

    it('falls back to duration analysis when the headers do not provide a duration', async () => {
        parseFile.mockImplementation((path, options) =>
            Promise.resolve({ common: {}, format: options.duration ? { duration: 180 } : {}, native: {} }),
        );
        const metadata = await readMetadata('track.mp3');
        expect(parseFile.mock.calls).toEqual([
            ['track.mp3', { duration: false }],
            ['track.mp3', { duration: true }],
        ]);
        expect(metadata.durationInMilliseconds).toBe(180000);
    });

    it('can read artwork without duration analysis', async () => {
        await readMetadata('track.mp3', { duration: false });
        expect(parseFile.mock.calls).toEqual([['track.mp3', { duration: false }]]);
    });

    it('keeps duration analysis but skips unused artwork when indexing tracks', async () => {
        await new FileMetadataFactory().create('track.mp3', false);
        expect(parseFile).toHaveBeenLastCalledWith('track.mp3', { duration: true, skipCovers: true });
    });

    it('does not mutate caller options or leak tag-only options into later reads', async () => {
        const options = Object.freeze({ duration: false, skipCovers: true });
        await readMetadata('tags.mp3', options);
        expect(parseFile).toHaveBeenLastCalledWith('tags.mp3', { duration: false, skipCovers: true });
        await readMetadata('track.mp3');
        expect(parseFile).toHaveBeenLastCalledWith('track.mp3', { duration: true });
    });

    it('reindexes ReplayGain without artwork or duration analysis and preserves stored duration', async () => {
        parseFile.mockResolvedValue({
            common: {
                replayGainTrackGain: { dB: -6.2 },
                replayGainTrackPeak: { ratio: 0.988 },
                replayGainAlbumGain: { dB: -4.5 },
                replayGainAlbumPeak: { ratio: 0.999 },
            },
            format: {},
            native: {},
        });
        const logger = { error: jest.fn() };
        const filler = new TrackFiller(new FileMetadataFactory(), {}, new TrackFieldCreator(), {}, {}, {}, {}, logger);
        const track = { path: 'track.mp3', duration: 180000 };

        await filler.addReplayGainMetadataToTrack(track);

        expect(parseFile.mock.calls).toEqual([['track.mp3', { duration: false, skipCovers: true }]]);
        expect(track).toMatchObject({
            duration: 180000,
            replayGainTrackGain: -6.2,
            replayGainTrackPeak: 0.988,
            replayGainAlbumGain: -4.5,
            replayGainAlbumPeak: 0.999,
            indexingSuccess: 1,
        });
        expect(logger.error).not.toHaveBeenCalled();
    });
});
