import { Logger } from '../../../common/logger';
import { SettingsBase } from '../../../common/settings/settings.base';
import { EqualizerServiceBase } from '../../equalizer/equalizer.service.base';
import { AudioEqualizer } from './audio-equalizer';

/**
 * The audio chain of a player: audio element, equalizer, analyser, output device.
 * Meant to live as long as the application, so the equalizer is never unregistered.
 */
export class AudioOutput {
    private readonly _audioContext: AudioContext;
    private readonly _analyser: AnalyserNode;
    private readonly _equalizer: AudioEqualizer;

    public constructor(
        private equalizerService: EqualizerServiceBase,
        private settings: SettingsBase,
        private logger: Logger,
    ) {
        this._audioContext = new AudioContext();

        this._analyser = this._audioContext.createAnalyser();
        this._analyser.fftSize = 128;

        this._equalizer = new AudioEqualizer(this._audioContext);
        this._equalizer.output.connect(this._analyser);
        this._analyser.connect(this._audioContext.destination);
        this.equalizerService.register(this._equalizer);

        void this.setAudioOutputDeviceAsync(this.settings.preferredAudioOutputDeviceId);
    }

    public get analyser(): AnalyserNode {
        return this._analyser;
    }

    // An element can only be connected once, and is never garbage collected afterwards. So, reuse the connected elements.
    public connect(audio: HTMLAudioElement): void {
        this._audioContext.createMediaElementSource(audio).connect(this._equalizer.input);
    }

    public async setAudioOutputDeviceAsync(deviceId: string): Promise<void> {
        try {
            // setSinkId() on AudioContext is not yet part of the TS lib.dom typings.
            // eslint-disable-next-line @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-explicit-any
            await (this._audioContext as any).setSinkId(deviceId !== '' ? deviceId : 'default');
        } catch (e: unknown) {
            this.logger.error(e, `Could not set audio output device '${deviceId}'`, 'AudioOutput', 'setAudioOutputDeviceAsync');
        }
    }
}
