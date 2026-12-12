import { readMetadata, updateFile } from '../../../../main/metadata/music-metadata-adapter';
import { MusicFileMetadata } from './music-file-metadata';

jest.mock('../../../../main/metadata/music-metadata-adapter', () => ({
    updateFile: jest.fn(),
    readMetadata: jest.fn(),
    extendedTagKeys: jest.requireActual('../../../../main/metadata/music-metadata-adapter').extendedTagKeys,
}));

describe('editor metadata writes', () => {
    beforeEach(() => jest.resetAllMocks());

    it.each([
        'track.mp3',
        'track.FLAC',
        'track.ogg',
        'track.OGG',
        'track.opus',
        'track.OPUS',
        'track.mp4',
        'track.MP4',
        'track.m4a',
        'track.M4A',
        'track.wav',
        'track.WAV',
    ])('awaits %s writes and preserves lyrics and ratings', async (path) => {
        let finish!: () => void;
        (updateFile as jest.Mock).mockReturnValue(
            new Promise<void>((resolve) => {
                finish = resolve;
            }),
        );
        const metadata = new MusicFileMetadata(path);
        metadata.title = '中文 title';
        metadata.artists = ['One', 'Two'];
        metadata.lyrics = 'Existing lyrics';
        let saved = false;
        const saving = metadata.save().then(() => {
            saved = true;
        });
        expect(saved).toBe(false);
        expect(updateFile).toHaveBeenCalledWith(path, { title: '中文 title', artist: 'One; Two', artists: ['One', 'Two'] }, undefined);
        const patch = (updateFile as jest.Mock).mock.calls[0][1];
        expect(patch).not.toHaveProperty('lyrics');
        expect(patch).not.toHaveProperty('rating');
        finish();
        await saving;
        expect(saved).toBe(true);
    });

    it.each(['track.flac', 'track.mp4', 'track.m4a'])('propagates %s write failures', async (path) => {
        (updateFile as jest.Mock).mockRejectedValue(new Error('disk full'));
        const metadata = new MusicFileMetadata(path);
        metadata.title = 'Changed';
        await expect(metadata.save()).rejects.toThrow('disk full');
    });
    it.each(Array.from({ length: 11 }, (_, rating) => rating))(
        'passes UI rating %s without rescaling and resets dirty state after success',
        async (rating) => {
            const metadata = new MusicFileMetadata('track.mp3');
            metadata.rating = rating;
            await metadata.save();
            expect(updateFile).toHaveBeenLastCalledWith('track.mp3', expect.any(Object), rating);
            await metadata.save();
            expect(updateFile).toHaveBeenCalledTimes(1);
        },
    );

    it('retains a changed rating after a rejected save', async () => {
        const metadata = new MusicFileMetadata('track.wav');
        metadata.rating = 7;
        (updateFile as jest.Mock).mockRejectedValueOnce(new Error('failure'));
        await expect(metadata.save()).rejects.toThrow('failure');
        await metadata.save();
        expect(updateFile).toHaveBeenLastCalledWith('track.wav', expect.any(Object), 7);
    });

    it('loads the common adapter without marking the rating dirty', async () => {
        (readMetadata as jest.Mock).mockResolvedValue({ title: 'Loaded', artists: ['One', 'Two'], rating: 9 });
        const metadata = new MusicFileMetadata('track.wav');
        await metadata.loadAsync();
        expect(metadata.artists).toEqual(['One', 'Two']);
        expect(metadata.rating).toBe(9);
        await metadata.save();
        expect(updateFile).not.toHaveBeenCalled();
        metadata.artists.push('Three');
        (updateFile as jest.Mock).mockRejectedValueOnce(new Error('disk full'));
        await expect(metadata.save()).rejects.toThrow('disk full');
        await metadata.save();
        expect(updateFile).toHaveBeenLastCalledWith(
            'track.wav',
            { artist: 'One; Two; Three', artists: ['One', 'Two', 'Three'] },
            undefined,
        );
    });

    it('writes an extended tag only once it is set, and removes it once it is emptied', async () => {
        (readMetadata as jest.Mock).mockResolvedValue({ title: 'Loaded', extendedTags: { isrcs: ['GBCEL1200431'], barcode: '1234' }, rating: 0 });
        const metadata = new MusicFileMetadata('track.flac');
        await metadata.loadAsync();

        await metadata.save();
        expect(updateFile).not.toHaveBeenCalled();

        metadata.extendedTags = { ...metadata.extendedTags, mbRecordingId: 'recording-id', mbArtistId: ['artist-1'], barcode: null };
        await metadata.save();
        expect(updateFile).toHaveBeenLastCalledWith(
            'track.flac',
            { mbRecordingId: 'recording-id', mbArtistId: ['artist-1'], barcode: null },
            undefined,
        );
    });
});
