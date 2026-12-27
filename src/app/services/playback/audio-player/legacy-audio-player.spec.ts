import { Mock } from 'typemoq';
import { Logger } from '../../../common/logger';
import { MathExtensions } from '../../../common/math-extensions';
import { SettingsMock } from '../../../testing/settings-mock';
import { EqualizerServiceBase } from '../../equalizer/equalizer.service.base';
import { TrackModel } from '../../track/track-model';
import { LegacyAudioPlayer } from './legacy-audio-player';

jest.mock('./audio-equalizer', () => ({ AudioEqualizer: jest.fn(() => ({ input: {}, output: { connect: jest.fn() } })) }));

describe('LegacyAudioPlayer', () => {
    const originalGlobals = { AudioContext: globalThis.AudioContext, Audio: globalThis.Audio };

    let audios: any[];
    let audioContext: any;
    let player: LegacyAudioPlayer;

    const createTrack = (number: number): TrackModel => ({ path: `/${number}.ogg` }) as TrackModel;

    beforeEach(() => {
        audios = [];
        audioContext = {
            createAnalyser: () => ({ connect: jest.fn() }),
            createMediaElementSource: jest.fn(() => ({ connect: jest.fn() })),
            setSinkId: jest.fn().mockResolvedValue(undefined),
        };

        Object.assign(globalThis, {
            AudioContext: jest.fn(() => audioContext),
            Audio: jest.fn(() => {
                const audio = {
                    play: jest.fn().mockResolvedValue(undefined),
                    pause: jest.fn(),
                    load: jest.fn(),
                    removeAttribute: jest.fn(),
                    setSinkId: jest.fn(),
                };
                audios.push(audio);

                return audio;
            }),
        });

        player = new LegacyAudioPlayer(
            new MathExtensions(),
            Mock.ofType<EqualizerServiceBase>().object,
            Mock.ofType<Logger>().object,
            new SettingsMock(),
        );
    });

    afterEach(() => {
        Object.assign(globalThis, originalGlobals);
    });

    it('should apply pitch preservation to both audio elements', () => {
        player.setPreservesPitch(false);

        expect(audios.map((x) => x.preservesPitch)).toEqual([false, false]);
    });

    it('should play all tracks with the same 2 audio elements', async () => {
        for (let number = 1; number <= 4; number++) {
            player.setVolume(number / 10);
            const previousAudio: any = player.getAudio();
            await player.playAsync(createTrack(number));
            const audio: any = player.getAudio();

            expect(audio).not.toBe(previousAudio);
            expect(audio.src).toEqual(`file:////${number}.ogg`);
            expect(audio.volume).toEqual(previousAudio.volume);
            expect(previousAudio.removeAttribute).toHaveBeenLastCalledWith('src');
        }

        expect(audios.length).toEqual(2);
        expect(audioContext.createMediaElementSource).toHaveBeenCalledTimes(2);
    });

    it('should ignore an aborted track when its audio element is already used for a newer track', async () => {
        const failedPaths: string[] = [];
        player.playbackFailed$.subscribe((path) => failedPaths.push(path));
        let abort: (e: Error) => void = () => {};
        audios[1].play.mockReturnValueOnce(new Promise((_, reject) => (abort = reject)));

        const abortedTrack: Promise<void> = player.playAsync(createTrack(1));
        await player.playAsync(createTrack(2));
        await player.playAsync(createTrack(3));
        abort(new Error('The play() request was interrupted'));
        await abortedTrack;

        expect(player.getAudio()).toBe(audios[1]);
        expect(failedPaths).toEqual([]);
    });
});
