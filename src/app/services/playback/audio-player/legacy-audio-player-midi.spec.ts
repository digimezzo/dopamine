import { TrackModel } from '../../track/track-model';
import { DecodedAudioSource } from '../decoded-audio-source';
import { LegacyAudioPlayer } from './legacy-audio-player';

describe('LegacyAudioPlayer with MIDI', () => {
    it('should not wait for synthesis when starting paused', async () => {
        // Arrange
        const node = { connect: jest.fn(), gain: {}, frequency: {}, Q: {} };
        global.AudioContext = jest
            .fn()
            .mockImplementation(() => ({
                createAnalyser: () => node,
                createGain: () => node,
                createBiquadFilter: () => node,
                createMediaElementSource: () => node,
            })) as never;
        jest.spyOn(DecodedAudioSource, 'resolveAsync').mockReturnValue(new Promise<string>(() => {}));
        const player = new LegacyAudioPlayer({} as never, { register: jest.fn() } as never, { error: jest.fn() } as never, {} as never);
        jest.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});

        // Act, Assert: this would time out if it waited for the synthesis, which never completes here
        await expect(player.startPausedAsync({ path: '/music/song.mid' } as TrackModel, 10)).resolves.toBeUndefined();
    });
});
