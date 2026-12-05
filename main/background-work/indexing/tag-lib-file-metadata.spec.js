jest.mock('@digimezzo/node-taglib-sharp', () => ({
    File: { createFromPath: jest.fn() },
    PictureType: { NotAPicture: 0 },
    TagTypes: { Id3v2: 1 },
    Id3v2FrameClassType: { PopularimeterFrame: 1 },
}));

const { File } = require('@digimezzo/node-taglib-sharp');
const { TagLibFileMetadata } = require('./tag-lib-file-metadata');

describe('TagLibFileMetadata', () => {
    it('reads each metadata getter once and preserves its values and defaults', () => {
        const values = {
            performers: ['Artist'],
            title: 'Title',
            album: 'Album',
            albumArtists: ['Album Artist\u0000'],
            genres: ['Genre'],
            year: NaN,
            comment: null,
            grouping: 'Group',
            track: 3,
            trackCount: null,
            disc: 2,
            discCount: 4,
            lyrics: 'Lyrics',
            composers: ['Composer'],
            conductor: 'Conductor',
            beatsPerMinute: 120,
            replayGainTrackGain: -5,
            replayGainTrackPeak: 0.9,
            replayGainAlbumGain: NaN,
            replayGainAlbumPeak: 0.8,
            pictures: [{ type: 1, data: { toBase64String: () => 'aGVsbG8=' } }],
        };
        const propertyValues = { durationMilliseconds: 1234, audioBitrate: NaN, audioSampleRate: 44100 };
        const getters = {};
        const makeGetters = (source) =>
            Object.fromEntries(
                Object.entries(source).map(([name, value]) => {
                    getters[name] = jest.fn(() => value);
                    return [name, { enumerable: true, get: getters[name] }];
                }),
            );
        const tag = Object.defineProperties({}, makeGetters(values));
        const properties = Object.defineProperties({}, makeGetters(propertyValues));
        File.createFromPath.mockReturnValue({ tag, properties, getTag: () => ({ getFramesByClassType: () => [] }) });

        const metadata = new TagLibFileMetadata('track.wav');

        for (const getter of Object.values(getters)) {
            expect(getter).toHaveBeenCalledTimes(1);
        }
        expect(metadata).toEqual(
            expect.objectContaining({
                artists: ['Artist'],
                title: 'Title',
                album: 'Album',
                albumArtists: ['Album Artist'],
                genres: ['Genre'],
                year: 0,
                comment: '',
                grouping: 'Group',
                trackNumber: 3,
                trackCount: 0,
                discNumber: 2,
                discCount: 4,
                lyrics: 'Lyrics',
                composers: ['Composer'],
                conductor: 'Conductor',
                beatsPerMinute: 120,
                replayGainTrackGain: -5,
                replayGainTrackPeak: 0.9,
                replayGainAlbumGain: 0,
                replayGainAlbumPeak: 0.8,
                picture: Buffer.from('hello'),
                durationInMilliseconds: 1234,
                bitRate: 0,
                sampleRate: 44100,
            }),
        );
    });

    it('does not access pictures when picture extraction is disabled', () => {
        const getPictures = jest.fn(() => [{ type: 1, data: { toBase64String: () => 'aGVsbG8=' } }]);
        const tag = {
            title: 'Title',
            get pictures() {
                return getPictures();
            },
        };
        File.createFromPath.mockReturnValue({
            tag,
            getTag: () => ({ getFramesByClassType: () => [] }),
        });

        const metadata = new TagLibFileMetadata('track.mp3', false);

        expect(metadata.title).toBe('Title');
        expect(metadata.picture).toBeUndefined();
        expect(getPictures).not.toHaveBeenCalled();
        expect(new TagLibFileMetadata('track.mp3').picture).toEqual(Buffer.from('hello'));
    });
});
