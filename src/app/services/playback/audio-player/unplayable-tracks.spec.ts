import { Mock } from 'typemoq';
import { Logger } from '../../../common/logger';
import { MathExtensions } from '../../../common/math-extensions';
import { SettingsMock } from '../../../testing/settings-mock';
import { EqualizerServiceBase } from '../../equalizer/equalizer.service.base';
import { TrackModel } from '../../track/track-model';
import { CrossfadeAudioPlayer } from './crossfade-audio-player';
import { GaplessAudioPlayer } from './gapless-audio-player';

jest.mock('./audio-equalizer', () => ({ AudioEqualizer: jest.fn(() => ({ input: {}, output: { connect: jest.fn() } })) }));

describe('Unplayable tracks', () => {
    const originalGlobals = { AudioContext: globalThis.AudioContext, Audio: globalThis.Audio, fetch: globalThis.fetch };

    const track: TrackModel = { path: '/1.mp3', number: 1 } as TrackModel;
    const unplayableTrack: TrackModel = { path: '/2.mp4', number: 2 } as TrackModel;
    const flushAsync = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 50));

    let audioContext: any;
    let audios: any[];

    beforeEach(() => {
        const createNode = () => ({
            connect: jest.fn(),
            disconnect: jest.fn(),
            start: jest.fn(),
            stop: jest.fn(),
            gain: { value: 1, setValueAtTime: jest.fn() },
            playbackRate: { setValueAtTime: jest.fn() },
        });

        audios = [];
        audioContext = {
            currentTime: 0,
            createGain: createNode,
            createAnalyser: createNode,
            createBufferSource: createNode,
            createMediaElementSource: createNode,
            setSinkId: jest.fn().mockResolvedValue(undefined),
            resume: jest.fn().mockResolvedValue(undefined),
            decodeAudioData: jest.fn().mockResolvedValue({ duration: 60 }),
        };

        Object.assign(globalThis, {
            AudioContext: jest.fn(() => audioContext),
            Audio: jest.fn(() => {
                const audio = {
                    play: jest.fn().mockResolvedValue(undefined),
                    pause: jest.fn(),
                    load: jest.fn(),
                    setSinkId: jest.fn(),
                    currentTime: 0,
                    duration: 60,
                };
                audios.push(audio);

                return audio;
            }),
            fetch: jest.fn().mockResolvedValue({ ok: true, blob: () => Promise.resolve(new Blob(['audio'])) }),
        });
    });

    afterEach(() => {
        Object.assign(globalThis, originalGlobals);
    });

    describe('GaplessAudioPlayer', () => {
        let player: GaplessAudioPlayer;
        let failedPaths: string[];

        beforeEach(() => {
            player = new GaplessAudioPlayer(
                new MathExtensions(),
                Mock.ofType<EqualizerServiceBase>().object,
                Mock.ofType<Logger>().object,
                new SettingsMock(),
            );
            failedPaths = [];
            player.playbackFailed$.subscribe((path) => failedPaths.push(path));
        });

        const failures: [string, () => void][] = [
            ['cannot be decoded', () => audioContext.decodeAudioData.mockRejectedValue(new Error('Unable to decode audio data'))],
            ['is missing', () => (globalThis.fetch as jest.Mock).mockRejectedValue(new TypeError('Failed to fetch'))],
        ];

        it.each(failures)('should not fail while the current track is playing if the preloaded track %s', async (_, fail) => {
            await player.playAsync(track);
            await flushAsync();

            fail();
            player.preloadNext(unplayableTrack);
            await flushAsync();

            expect(failedPaths).toEqual([]);
        });

        it('should fail immediately, but only once, if preloading the track to play already failed', async () => {
            await player.playAsync(track);
            await flushAsync();
            failures[0][1]();
            player.preloadNext(unplayableTrack);
            await flushAsync();

            void player.playAsync(unplayableTrack);
            expect(failedPaths).toEqual(['file:////2.mp4']);

            void player.playAsync(unplayableTrack);
            expect(failedPaths).toEqual(['file:////2.mp4']);
            await flushAsync();
            expect(failedPaths).toEqual(['file:////2.mp4', 'file:////2.mp4']);
        });

        it.each(failures)('should fail if the track to play %s', async (_, fail) => {
            fail();
            await player.playAsync(unplayableTrack);
            await flushAsync();

            expect(failedPaths).toEqual(['file:////2.mp4']);
        });

        it.each(failures)('should not fail if playback was stopped before it was known that the track %s', async (_, fail) => {
            fail();
            await player.playAsync(unplayableTrack);
            player.stop();
            await flushAsync();

            expect(failedPaths).toEqual([]);
        });
    });

    describe('CrossfadeAudioPlayer', () => {
        it('should finish the current track if the preloaded track cannot be played', async () => {
            const player = new CrossfadeAudioPlayer(
                new MathExtensions(),
                Object.assign(new SettingsMock(), { crossfadeDuration: 5 }),
                Mock.ofType<EqualizerServiceBase>().object,
                Mock.ofType<Logger>().object,
            );
            let finishedCount = 0;
            player.playbackFinished$.subscribe(() => finishedCount++);

            await player.playAsync(track);
            player.preloadNext(unplayableTrack);
            const [currentAudio, nextAudio] = audios;
            nextAudio.play.mockRejectedValue(new Error('No supported source was found'));
            currentAudio.currentTime = 56;
            await new Promise((resolve) => setTimeout(resolve, 600));
            expect(nextAudio.play).toHaveBeenCalledTimes(1);

            currentAudio.onended();
            player.stop();

            expect(finishedCount).toEqual(1);
        });
    });
});
