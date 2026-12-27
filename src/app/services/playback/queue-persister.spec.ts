import { IMock, It, Mock } from 'typemoq';
import { QueuedTrack } from '../../data/entities/queued-track';
import { Track } from '../../data/entities/track';
import { QueuePersister } from './queue-persister';

describe('QueuePersister', () => {
    let queuedTrackRepositoryMock: IMock<any>;
    let trackRepositoryMock: IMock<any>;
    let fileAccessMock: IMock<any>;
    let sut: QueuePersister;

    function createQueuedTrack(path: string, orderId: number, isPlaying: number = 0): QueuedTrack {
        return Object.assign(new QueuedTrack(path), { orderId, isPlaying, progressSeconds: isPlaying ? 12 : 0 });
    }

    beforeEach(() => {
        queuedTrackRepositoryMock = Mock.ofType<any>();
        trackRepositoryMock = Mock.ofType<any>();
        fileAccessMock = Mock.ofType<any>();

        const trackModelFactory: any = {
            createFromTrack: (track: Track) => ({ path: track.path, source: 'collection' }),
            createFromFileAsync: (path: string) => Promise.resolve({ path, source: 'file' }),
        };

        trackRepositoryMock.setup((x) => x.getTracksForPaths(It.isAny())).returns(() => [new Track('/music/a.mp3')]);
        fileAccessMock.setup((x) => x.pathExists('/downloads/b.mp3')).returns(() => true);
        fileAccessMock.setup((x) => x.pathExists('/downloads/gone.mp3')).returns(() => false);

        sut = new QueuePersister(
            queuedTrackRepositoryMock.object,
            trackRepositoryMock.object,
            trackModelFactory,
            { albumKeyIndex: '' } as any,
            fileAccessMock.object,
            Mock.ofType<any>().object,
        );
    });

    it('should restore files which are not in the collection, and skip files which no longer exist', async () => {
        queuedTrackRepositoryMock
            .setup((x) => x.getSavedQueuedTracks())
            .returns(() => [
                createQueuedTrack('/downloads/b.mp3', 2, 1),
                createQueuedTrack('/music/a.mp3', 0),
                createQueuedTrack('/downloads/gone.mp3', 1),
                createQueuedTrack('/music/a.mp3', 3),
            ]);

        const info = await sut.restoreAsync();

        expect(info.tracks.map((x: any) => `${x.source}:${x.path}`)).toEqual([
            'collection:/music/a.mp3',
            'file:/downloads/b.mp3',
            'collection:/music/a.mp3',
        ]);
        expect(info.playbackOrder).toEqual([0, 1, 2]);
        expect(info.playingTrack?.path).toEqual('/downloads/b.mp3');
        expect(info.progressSeconds).toEqual(12);
    });
});
