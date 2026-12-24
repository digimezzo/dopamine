const { Track } = require('../data/entities/track');
const { TrackFieldCreator } = require('./track-field-creator');
const { TrackFiller } = require('./track-filler');

describe('TrackFiller', () => {
    describe('addFileMetadataToTrack', () => {
        it.each([
            ['set dateAdded to the current date for a new track', 0, 123],
            ['keep dateAdded of an existing track', 99, 99],
        ])('should %s', async (_, dateAdded, expectedDateAdded) => {
            const track = new Track('/home/user/Music/Track 1.mp3');
            track.dateAdded = dateAdded;
            const sut = new TrackFiller(
                { create: () => ({}) },
                { generateAlbumKey: jest.fn(), generateAlbumKey2: jest.fn(), generateAlbumKey3: jest.fn() },
                new TrackFieldCreator(),
                { joinUnsplittableMetadata: () => [] },
                { getMimeTypeForFileExtension: jest.fn() },
                {
                    getFileName: jest.fn(),
                    getFileSizeInBytes: jest.fn(),
                    getDirectoryPath: jest.fn(),
                    getFileExtension: jest.fn(),
                    getDateCreatedInTicks: jest.fn(),
                    getDateModifiedInTicks: jest.fn(),
                },
                { convertDateToTicks: () => 123 },
                { error: jest.fn() },
            );

            await sut.addFileMetadataToTrack(track, false);

            expect(track.indexingSuccess).toBe(1);
            expect(track.dateAdded).toBe(expectedDateAdded);
            expect(track.dateLastSynced).toBe(123);
        });
    });
});
