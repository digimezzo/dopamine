import { IMock, It, Mock, Times } from 'typemoq';
import { Logger } from '../../../common/logger';
import { SettingsBase } from '../../../common/settings/settings.base';
import { EqualizerServiceBase } from '../../equalizer/equalizer.service.base';
import { AudioEqualizer } from './audio-equalizer';
import { AudioOutput } from './audio-output';

describe('AudioOutput', () => {
    const originalAudioContext = global.AudioContext;

    let equalizerServiceMock: IMock<EqualizerServiceBase>;
    let settingsMock: IMock<SettingsBase>;
    let loggerMock: IMock<Logger>;
    let audioContext: {
        destination: object;
        createAnalyser: jest.Mock;
        createGain: jest.Mock;
        createBiquadFilter: jest.Mock;
        createMediaElementSource: jest.Mock;
        setSinkId: jest.Mock;
    };

    beforeEach(() => {
        audioContext = {
            destination: {},
            createAnalyser: jest.fn(() => ({ connect: jest.fn() })),
            createGain: jest.fn(() => ({ connect: jest.fn() })),
            createBiquadFilter: jest.fn(() => ({ connect: jest.fn(), Q: {}, frequency: {}, gain: {} })),
            createMediaElementSource: jest.fn(() => ({ connect: jest.fn() })),
            setSinkId: jest.fn().mockResolvedValue(undefined),
        };
        global.AudioContext = jest.fn(() => audioContext) as unknown as typeof AudioContext;

        equalizerServiceMock = Mock.ofType<EqualizerServiceBase>();
        settingsMock = Mock.ofType<SettingsBase>();
        settingsMock.setup((x) => x.preferredAudioOutputDeviceId).returns(() => 'speakers');
        loggerMock = Mock.ofType<Logger>();
    });

    afterAll(() => {
        global.AudioContext = originalAudioContext;
    });

    function createOutput(): AudioOutput {
        return new AudioOutput(equalizerServiceMock.object, settingsMock.object, loggerMock.object);
    }

    it('should register an equalizer and use the preferred output device', () => {
        const output = createOutput();

        expect(output.analyser.fftSize).toEqual(128);
        expect(audioContext.setSinkId).toHaveBeenCalledWith('speakers');
        equalizerServiceMock.verify((x) => x.register(It.is((e) => e instanceof AudioEqualizer)), Times.once());
    });

    it('should connect an audio element', () => {
        const audio = {} as HTMLAudioElement;

        createOutput().connect(audio);

        expect(audioContext.createMediaElementSource).toHaveBeenCalledWith(audio);
    });

    it('should use the default device when no device is given', async () => {
        await createOutput().setAudioOutputDeviceAsync('');

        expect(audioContext.setSinkId).toHaveBeenLastCalledWith('default');
    });

    it('should log instead of failing when the output device cannot be set', async () => {
        const output = createOutput();
        audioContext.setSinkId.mockRejectedValue(new Error('gone'));

        await output.setAudioOutputDeviceAsync('headphones');

        loggerMock.verify((x) => x.error(It.isAny(), It.isAnyString(), 'AudioOutput', 'setAudioOutputDeviceAsync'), Times.once());
    });
});
