const { promises: fs } = require('fs');
const { loadEsm } = require('load-esm');
const { readAudioProperties, readMetadata, updateFile } = require('./music-metadata-adapter');
const { FileMetadataFactory } = require('../background-work/indexing/file-metadata.factory');
const { TrackFiller } = require('../background-work/indexing/track-filler');
const { TrackFieldCreator } = require('../background-work/indexing/track-field-creator');

jest.mock('load-esm', () => ({ loadEsm: jest.fn() }));

const mockFileWithoutId3Tag = () =>
    jest.spyOn(fs, 'open').mockResolvedValue({ read: async () => ({ bytesRead: 0 }), close: async () => {} });

describe('metadata read policies', () => {
    let parseFile;

    beforeEach(() => {
        jest.resetAllMocks();
        mockFileWithoutId3Tag();
        parseFile = jest.fn().mockResolvedValue({ common: {}, format: {}, native: {} });
        loadEsm.mockResolvedValue({ parseFile });
    });

    it('reads the duration in one pass, estimating it from the file size for a constant bitrate stream', async () => {
        parseFile.mockResolvedValue({ common: {}, format: { duration: 180, bitrate: 171408.17 }, native: {} });
        const metadata = await readMetadata('track.mp3');
        expect(parseFile.mock.calls).toEqual([['track.mp3', { duration: true, estimateCbrDuration: true }]]);
        expect(metadata.durationInMilliseconds).toBe(180000);
        expect(metadata.bitRate).toBe(171);
    });

    it('can read artwork without duration analysis', async () => {
        await readMetadata('track.mp3', { duration: false });
        expect(parseFile.mock.calls).toEqual([['track.mp3', { duration: false }]]);
    });

    it('keeps duration analysis but skips unused artwork when indexing tracks', async () => {
        await new FileMetadataFactory().create('track.mp3', false);
        expect(parseFile).toHaveBeenLastCalledWith('track.mp3', { duration: true, estimateCbrDuration: true, skipCovers: true });
    });

    it('reads the CAF tags which music-metadata does not map', async () => {
        const native = {
            CAF: Object.entries({ 'album artist': 'Someone', 'Disc Number': '1/2', lyrics: 'La la', comment: 'Nice' }).map(([id, value]) => ({
                id,
                value,
            })),
        };
        parseFile.mockResolvedValue({ common: { title: 'Title' }, format: {}, native });
        expect(await readMetadata('track.caf')).toMatchObject({
            title: 'Title',
            albumArtists: ['Someone'],
            discNumber: 1,
            discCount: 2,
            lyrics: 'La la',
            comment: 'Nice',
        });
    });

    it('splits artists, album artists and genres at null characters', async () => {
        parseFile.mockResolvedValue({
            common: { artists: ['A\0B', 'C'], albumArtist: 'D\0', genres: ['Punk\0', 'Rock'] },
            format: {},
            native: {},
        });

        const metadata = await readMetadata('track.flac');

        expect(metadata.artists).toEqual(['A', 'B', 'C']);
        expect(metadata.albumArtists).toEqual(['D']);
        expect(metadata.genres).toEqual(['Punk', 'Rock']);
    });

    it('reads each comment once, without the data of iTunes', async () => {
        const comments = [
            { descriptor: 'iTunNORM', text: ' 000002AC 000002C8 00001F2A 00002107' },
            { language: 'eng', text: 'My comment' },
            { language: 'XXX', text: ' My comment' },
            { language: 'deu', text: 'Mein Kommentar' },
            { descriptor: 'iTunSMPB', text: ' 00000000 00000210 00000A2C' },
        ];
        parseFile.mockResolvedValue({ common: { comments }, format: {}, native: {} });
        expect((await readMetadata('track.mp3')).comment).toBe('My comment\nMein Kommentar');
    });

    it('does not mutate caller options or leak tag-only options into later reads', async () => {
        const options = Object.freeze({ duration: false, skipCovers: true });
        await readMetadata('tags.mp3', options);
        expect(parseFile).toHaveBeenLastCalledWith('tags.mp3', { duration: false, skipCovers: true });
        await readMetadata('track.mp3');
        expect(parseFile).toHaveBeenLastCalledWith('track.mp3', { duration: true, estimateCbrDuration: true });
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

    it('preserves LRC timestamps from synchronized embedded lyrics', async () => {
        parseFile.mockResolvedValue({
            common: {
                lyrics: [
                    {
                        contentType: 1,
                        timeStampFormat: 2,
                        text: 'Line 1\nLine 2',
                        syncText: [
                            { timestamp: 17630, text: 'Line 1' },
                            { timestamp: 68890, text: 'Line 2' },
                        ],
                    },
                ],
            },
            format: {},
            native: {},
        });

        const metadata = await readMetadata('track.flac', { duration: false, skipCovers: true });
        expect(metadata.lyrics).toBe('[00:17.630]Line 1\n[01:08.890]Line 2');
    });

    it('does not duplicate lines when a file contains both LYRICS and UNSYNCEDLYRICS entries', async () => {
        parseFile.mockResolvedValue({
            common: {
                lyrics: [
                    {
                        contentType: 1,
                        timeStampFormat: 2,
                        text: 'Line 1\nLine 2',
                        syncText: [
                            { timestamp: 17630, text: 'Line 1' },
                            { timestamp: 68890, text: 'Line 2' },
                        ],
                    },
                    {
                        contentType: 1,
                        timeStampFormat: 2,
                        text: 'Line 1\nLine 2',
                        syncText: [
                            { timestamp: 17630, text: 'Line 1' },
                            { timestamp: 68890, text: 'Line 2' },
                        ],
                    },
                ],
            },
            format: {},
            native: {},
        });

        const metadata = await readMetadata('track.flac', { duration: false, skipCovers: true });
        expect(metadata.lyrics).toBe('[00:17.630]Line 1\n[01:08.890]Line 2');
    });

    it('returns plain embedded lyrics when no synchronized timestamps are present', async () => {
        parseFile.mockResolvedValue({
            common: {
                lyrics: [
                    {
                        contentType: 1,
                        timeStampFormat: 0,
                        text: 'Plain line 1\nPlain line 2',
                        syncText: [],
                    },
                ],
            },
            format: {},
            native: {},
        });

        const metadata = await readMetadata('track.flac', { duration: false, skipCovers: true });
        expect(metadata.lyrics).toBe('Plain line 1\nPlain line 2');
    });

    it('handles missing syncText text safely and rounds timestamps near 60 seconds without producing 60.000', async () => {
        parseFile.mockResolvedValue({
            common: {
                lyrics: [
                    {
                        contentType: 1,
                        timeStampFormat: 2,
                        syncText: [
                            { timestamp: 59999.9, text: 'Boundary line' },
                            { timestamp: 61000, text: undefined },
                        ],
                    },
                ],
            },
            format: {},
            native: {},
        });

        const metadata = await readMetadata('track.flac', { duration: false, skipCovers: true });
        expect(metadata.lyrics).toBe('[01:00.000]Boundary line\n[01:01.000]');
    });
});

describe('ratings', () => {
    beforeEach(mockFileWithoutId3Tag);

    it.each(['track.m4a', 'track.m4r'])('are written as an iTunes tag in %s', async (path) => {
        const update = jest.fn();
        loadEsm.mockResolvedValue({ updateFile: update });

        await updateFile(path, {}, 8);

        expect(update).toHaveBeenCalledWith(path, { native: { '----:com.apple.iTunes:DOPAMINE_RATING': '8' } });
    });

    it.each(['track.mp3', 'track.aac'])('are written as an ID3 popularimeter in %s', async (path) => {
        const update = jest.fn();
        const file = { metadata: { format: { tagTypes: [] }, common: {} } };
        loadEsm.mockResolvedValue({ updateFile: update, MediaFile: { open: jest.fn().mockResolvedValue(file) } });

        await updateFile(path, {}, 10);

        expect(update).toHaveBeenCalledWith(path, { rating: [{ source: 'Windows Media Player 9 Series', rating: 1 }] });
    });
});

describe('readAudioProperties', () => {
    let parseFile;

    beforeEach(() => {
        jest.resetAllMocks();
        mockFileWithoutId3Tag();
        parseFile = jest.fn();
        loadEsm.mockResolvedValue({ parseFile });
    });

    it('maps the technical properties of the audio', async () => {
        parseFile.mockResolvedValue({
            common: {},
            format: { codec: 'FLAC', bitrate: 912345, sampleRate: 96000, bitsPerSample: 24, numberOfChannels: 2, duration: 2, lossless: true },
            native: {},
        });

        expect(await readAudioProperties('track.flac')).toEqual({
            codec: 'FLAC',
            bitRate: 912,
            sampleRate: 96000,
            bitsPerSample: 24,
            numberOfChannels: 2,
            durationInMilliseconds: 2000,
            lossless: true,
        });
    });

    it('returns empty values for properties which the file does not provide', async () => {
        parseFile.mockResolvedValue({ common: {}, format: {}, native: {} });

        expect(await readAudioProperties('track.mp3')).toEqual({
            codec: '',
            bitRate: 0,
            sampleRate: 0,
            bitsPerSample: 0,
            numberOfChannels: 0,
            durationInMilliseconds: 0,
            lossless: undefined,
        });
    });
});
