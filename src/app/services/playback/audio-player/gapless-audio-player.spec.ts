import { Mock } from 'typemoq';
import { Logger } from '../../../common/logger';
import { MathExtensions } from '../../../common/math-extensions';
import { SettingsMock } from '../../../testing/settings-mock';
import { EqualizerServiceBase } from '../../equalizer/equalizer.service.base';
import { TrackModel } from '../../track/track-model';
import { DecodedAudioSource } from '../decoded-audio-source';
import { GaplessAudioPlayer } from './gapless-audio-player';

jest.mock('./audio-equalizer', () => ({ AudioEqualizer: jest.fn(() => ({ input: {}, output: { connect: jest.fn() } })) }));

describe('GaplessAudioPlayer', () => {
    const originalGlobals = {
        AudioContext: globalThis.AudioContext,
        Audio: globalThis.Audio,
        FileReader: globalThis.FileReader,
        fetch: globalThis.fetch,
    };

    let sourceNodes: any[];
    let audioContext: any;
    let player: GaplessAudioPlayer;

    const createTrack = (number: number): TrackModel => ({ path: `/${number}.flac`, number, durationInMilliseconds: 61000 }) as TrackModel;
    const flushAsync = (): Promise<void> => jest.advanceTimersByTimeAsync(0);

    beforeEach(async () => {
        jest.useFakeTimers();
        jest.spyOn(DecodedAudioSource, 'resolveAsync').mockImplementation((path) => Promise.resolve(path));
        sourceNodes = [];
        audioContext = {
            currentTime: 100,
            sampleRate: 48000,
            destination: {},
            createGain: () => ({ connect: jest.fn(), gain: { setValueAtTime: jest.fn() } }),
            createAnalyser: () => ({}),
            setSinkId: jest.fn().mockResolvedValue(undefined),
            decodeAudioData: jest.fn().mockResolvedValue({ duration: 60 }),
            createBuffer: (_: number, length: number, sampleRate: number) => ({ duration: length / sampleRate, copyToChannel: jest.fn() }),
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
            FileReader: jest.fn(() => {
                const reader: {
                    result: ArrayBuffer | null;
                    onloadend: (() => void) | null;
                    readAsArrayBuffer: (blob: Blob) => void;
                } = {
                    result: null,
                    onloadend: null,
                    readAsArrayBuffer: (blob) => {
                        void Promise.resolve().then(() => {
                            reader.result = new ArrayBuffer(blob.size);
                            reader.onloadend?.();
                        });
                    },
                };
                return reader;
            }),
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
        player.stop();
        jest.useRealTimers();
        jest.restoreAllMocks();
        Object.assign(globalThis, originalGlobals);
    });

    // The next track is only loaded near the end of the current track
    const preloadAsync = async (number: number): Promise<void> => {
        audioContext.currentTime = startTime(0) + 35;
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
        let finishDecoding!: (buffer: object) => void;
        audioContext.decodeAudioData.mockReturnValueOnce(new Promise((resolve) => (finishDecoding = resolve)));
        audioContext.currentTime = startTime(0) + 35;
        player.preloadNext(createTrack(2));
        await flushAsync();
        expect(audioContext.decodeAudioData).toHaveBeenCalledTimes(2);

        player.preloadNext(undefined);
        finishDecoding({ duration: 60 });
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

    it('should only load the next track 30 seconds before the current track ends', async () => {
        player.preloadNext(createTrack(2));

        await jest.advanceTimersByTimeAsync(29000);
        expect(globalThis.fetch).toHaveBeenCalledTimes(1);

        await jest.advanceTimersByTimeAsync(2000);
        expect(globalThis.fetch).toHaveBeenCalledTimes(2);
    });

    describe('starting with the first part of a track', () => {
        let finishDecoding: (buffer: object) => void;
        let finishedCount: number;

        beforeEach(async () => {
            const firstPart = {
                duration: 12.3,
                sampleRate: 48000,
                numberOfChannels: 1,
                getChannelData: () => new Float32Array(12.3 * 48000),
            };
            const file = new Blob([new Uint8Array(3 * 1024 * 1024)]);
            (globalThis.fetch as jest.Mock).mockResolvedValue({ ok: true, blob: () => Promise.resolve(file) });
            audioContext.decodeAudioData
                .mockResolvedValueOnce(firstPart)
                .mockReturnValueOnce(new Promise((resolve) => (finishDecoding = resolve)));
            finishedCount = 0;
            player.playbackFinished$.subscribe(() => finishedCount++);

            player.stop();
            sourceNodes = [];
            await player.playAsync(createTrack(2));
            await flushAsync();
        });

        it('should play the first part while the whole track is still being decoded', () => {
            audioContext.currentTime = startTime(0) + 3;

            expect(sourceNodes.length).toEqual(1);
            expect(sourceNodes[0].buffer.duration).toEqual(11);
            expect([player.progressSeconds, player.totalSeconds]).toEqual([3, 61]);
        });

        it.each([1, 1.1])('should continue with the whole track at the same sample at speed %s', async (rate) => {
            player.stop();
            player.setPlaybackRate(rate);
            audioContext.decodeAudioData
                .mockResolvedValueOnce({ duration: 12, sampleRate: 48000, numberOfChannels: 0 })
                .mockReturnValueOnce(new Promise((resolve) => (finishDecoding = resolve)));
            sourceNodes = [];
            await player.playAsync(createTrack(2));
            await flushAsync();

            audioContext.currentTime = startTime(0) + 0.6;
            finishDecoding({ duration: 60 });
            await flushAsync();

            const [switchTime, offset] = sourceNodes[1].start.mock.calls[0] as number[];
            expect(switchTime).toEqual(startTime(0) + 0.75);
            expect(offset).toBeCloseTo(0.75 * rate, 9);
            expect(offset * 48000).toBeCloseTo(Math.round(offset * 48000), 6);
            expect(sourceNodes[0].stop).toHaveBeenCalledWith(switchTime);

            audioContext.currentTime = startTime(0) + 2;
            expect(player.progressSeconds).toBeCloseTo(2 * rate, 9);
            expect(player.totalSeconds).toEqual(60);
        });

        it('should wait for the whole track when the first part ends too early', async () => {
            sourceNodes[0].onended();
            expect([finishedCount, player.progressSeconds]).toEqual([0, 11]);

            finishDecoding({ duration: 60 });
            await flushAsync();
            expect(sourceNodes[1].start.mock.calls[0][1]).toEqual(11);
        });

        it.each([
            ['pausing', (): unknown => player.pause(), 3, true],
            ['seeking', (): unknown => player.skipToSecondsAsync(40), 40, false],
        ])('should continue at the right position after %s', async (_, action, position, isPaused) => {
            audioContext.currentTime = startTime(0) + 3;
            action();
            expect(sourceNodes[0].stop).toHaveBeenCalled();
            expect(player.progressSeconds).toEqual(position);

            finishDecoding({ duration: 60 });
            await flushAsync();
            expect([player.isPaused, sourceNodes.length]).toEqual([isPaused, isPaused ? 1 : 2]);

            if (isPaused) {
                await player.resumeAsync();
            }

            expect(sourceNodes[sourceNodes.length - 1].start.mock.calls[0][1]).toEqual(position);
        });
    });
});
