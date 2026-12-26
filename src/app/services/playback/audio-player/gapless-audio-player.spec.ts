import { Mock } from 'typemoq';
import { Logger } from '../../../common/logger';
import { MathExtensions } from '../../../common/math-extensions';
import { SettingsMock } from '../../../testing/settings-mock';
import { EqualizerServiceBase } from '../../equalizer/equalizer.service.base';
import { TrackModel } from '../../track/track-model';
import { GaplessAudioPlayer } from './gapless-audio-player';

jest.mock('./audio-equalizer', () => ({ AudioEqualizer: jest.fn(() => ({ input: {}, output: { connect: jest.fn() } })) }));

describe('GaplessAudioPlayer', () => {
    const originalGlobals = { AudioContext: globalThis.AudioContext, Audio: globalThis.Audio, fetch: globalThis.fetch };

    let sourceNodes: any[];
    let audioContext: any;
    let player: GaplessAudioPlayer;

    const createTrack = (number: number): TrackModel => ({ path: `/${number}.flac`, number, durationInMilliseconds: 61000 }) as TrackModel;
    const flushAsync = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 50));

    beforeEach(async () => {
        sourceNodes = [];
        audioContext = {
            currentTime: 100,
            destination: {},
            createGain: () => ({ connect: jest.fn(), gain: { setValueAtTime: jest.fn() } }),
            createAnalyser: () => ({}),
            setSinkId: jest.fn().mockResolvedValue(undefined),
            decodeAudioData: jest.fn().mockResolvedValue({ duration: 60 }),
            createBufferSource: () => {
                const sourceNode = {
                    playbackRate: { setValueAtTime: jest.fn() },
                    connect: jest.fn(),
                    disconnect: jest.fn(),
                    start: jest.fn(),
                    stop: jest.fn(),
                };
                sourceNodes.push(sourceNode);

                return sourceNode;
            },
        };

        Object.assign(globalThis, {
            AudioContext: jest.fn(() => audioContext),
            Audio: jest.fn(() => ({ play: jest.fn().mockResolvedValue(undefined), pause: jest.fn(), setSinkId: jest.fn() })),
            fetch: jest.fn().mockResolvedValue({ ok: true, blob: () => Promise.resolve(new Blob(['audio'])) }),
        });

        player = new GaplessAudioPlayer(
            new MathExtensions(),
            Mock.ofType<EqualizerServiceBase>().object,
            Mock.ofType<Logger>().object,
            new SettingsMock(),
        );

        await player.playAsync(createTrack(1));
        await flushAsync();
    });

    afterEach(() => {
        Object.assign(globalThis, originalGlobals);
    });

    const preloadAsync = async (number: number): Promise<void> => {
        player.preloadNext(createTrack(number));
        await flushAsync();
    };

    const startTime = (index: number): number => sourceNodes[index].start.mock.calls[0][0] as number;

    it('should start the preloaded track exactly when the current track ends', async () => {
        await preloadAsync(2);

        expect(sourceNodes.length).toEqual(2);
        expect(startTime(1)).toBeCloseTo(startTime(0) + 60, 9);
    });

    it('should continue with the scheduled source when the current track ends', async () => {
        const preloadedTracks: TrackModel[] = [];
        player.playingPreloadedTrack$.subscribe((track) => preloadedTracks.push(track));
        await preloadAsync(2);

        audioContext.currentTime = startTime(1) + 1;
        sourceNodes[0].onended();

        expect(sourceNodes.length).toEqual(2);
        expect(sourceNodes[1].stop).not.toHaveBeenCalled();
        expect(preloadedTracks.map((track) => track.number)).toEqual([2]);
        expect(player.progressSeconds).toBeCloseTo(1, 9);
    });

    it('should cancel the scheduled track when pausing, and schedule it again when resuming', async () => {
        await preloadAsync(2);

        audioContext.currentTime = startTime(0) + 20;
        player.pause();
        expect(sourceNodes[1].stop).toHaveBeenCalledTimes(1);

        audioContext.currentTime = 500;
        await player.resumeAsync();

        expect(sourceNodes.length).toEqual(4);
        expect(startTime(3)).toBeCloseTo(startTime(2) + 40, 9);
    });

    it('should schedule the preloaded track again when seeking', async () => {
        await preloadAsync(2);

        await player.skipToSecondsAsync(50);

        expect(sourceNodes[1].stop).toHaveBeenCalledTimes(1);
        expect(startTime(3)).toBeCloseTo(startTime(2) + 10, 9);
    });

    it('should schedule the preloaded track again when changing the playback rate', async () => {
        await preloadAsync(2);

        audioContext.currentTime = startTime(0) + 20 - 0.05;
        player.setPlaybackRate(2);

        expect(sourceNodes[1].stop).toHaveBeenCalledTimes(1);
        expect(startTime(2)).toBeCloseTo(startTime(0) + 20 + 40 / 2, 9);
    });

    it.each([
        ['stopping', (): void => player.stop()],
        ['playing another track', (): void => void player.playAsync(createTrack(7))],
        ['preloading another track', (): void => player.preloadNext(createTrack(7))],
        ['forgetting the preloaded track', (): void => player.preloadNext(undefined)],
    ])('should cancel the scheduled track when %s', async (_, action) => {
        await preloadAsync(2);

        action();
        expect(sourceNodes[1].stop).toHaveBeenCalledTimes(1);

        await flushAsync();
    });

    it('should ignore a track which is no longer preloaded when its decoding finishes', async () => {
        player.preloadNext(createTrack(2));
        player.preloadNext(undefined);
        await flushAsync();

        expect(sourceNodes.length).toEqual(1);
    });

    it('should report that playback finished when there is no preloaded track', async () => {
        let finishedCount = 0;
        player.playbackFinished$.subscribe(() => finishedCount++);
        await preloadAsync(2);
        player.preloadNext(undefined);

        sourceNodes[0].onended();

        expect(finishedCount).toEqual(1);
    });

    it('should already have the position and length of the track while it is loading', async () => {
        let finishDecoding: (buffer: object) => void = () => {};
        audioContext.decodeAudioData.mockReturnValueOnce(new Promise((resolve) => (finishDecoding = resolve)));

        player.stop();
        await player.startPausedAsync(createTrack(2), 20);
        await flushAsync();
        expect([player.progressSeconds, player.totalSeconds]).toEqual([20, 61]);

        await player.skipToSecondsAsync(30);
        expect(player.progressSeconds).toEqual(30);

        finishDecoding({ duration: 60 });
        await flushAsync();
        expect([player.progressSeconds, player.totalSeconds]).toEqual([30, 60]);
    });
});
