import { IMock, Mock } from 'typemoq';
import { Logger } from '../../../common/logger';
import { MathExtensions } from '../../../common/math-extensions';
import { SettingsBase } from '../../../common/settings/settings.base';
import { EqualizerServiceBase } from '../../equalizer/equalizer.service.base';
import { RadioPlayer, RadioPlayerStatus } from './radio-player';

jest.mock('./audio-output', () => ({
    AudioOutput: jest.fn(() => ({ connect: jest.fn() })),
}));

describe('RadioPlayer', () => {
    const originalAudio = global.Audio;

    let audio: {
        src: string;
        volume: number;
        onended: (() => void) | null;
        onerror: (() => void) | null;
        play: jest.Mock;
        pause: jest.Mock;
        load: jest.Mock;
        removeAttribute: jest.Mock;
        readonly currentTime: number;
    };
    let isStalled: boolean;
    let loggerMock: IMock<Logger>;
    let player: RadioPlayer;
    let statuses: RadioPlayerStatus[];

    beforeEach(() => {
        isStalled = false;
        audio = {
            // The position of a healthy stream keeps advancing
            get currentTime(): number {
                return isStalled ? 1 : Date.now();
            },
            src: '',
            volume: 1,
            onended: null,
            onerror: null,
            play: jest.fn().mockResolvedValue(undefined),
            pause: jest.fn(),
            load: jest.fn(),
            removeAttribute: jest.fn(() => (audio.src = '')),
        };
        global.Audio = jest.fn(() => audio) as unknown as typeof Audio;
        loggerMock = Mock.ofType<Logger>();

        player = new RadioPlayer(
            new MathExtensions(),
            Mock.ofType<EqualizerServiceBase>().object,
            Mock.ofType<SettingsBase>().object,
            loggerMock.object,
        );
        statuses = [];
        player.status$.subscribe((status) => statuses.push(status));
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    afterAll(() => {
        global.Audio = originalAudio;
    });

    const flushAsync = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

    it('should connect and then play', async () => {
        await player.playAsync(['http://one']);

        expect(audio.src).toEqual('http://one');
        expect(statuses).toEqual(['stopped', 'connecting', 'playing']);
    });

    it('should try the next URL when one fails', async () => {
        audio.play.mockRejectedValueOnce(new Error('404'));

        await player.playAsync(['http://one', 'http://two']);

        expect(audio.src).toEqual('http://two');
        expect(statuses[statuses.length - 1]).toEqual('playing');
    });

    it('should fail when no URL works', async () => {
        audio.play.mockRejectedValue(new Error('404'));

        await player.playAsync(['http://one', 'http://two']);

        expect(audio.play).toHaveBeenCalledTimes(2);
        expect(statuses[statuses.length - 1]).toEqual('failed');
        expect(audio.src).toEqual('');
    });

    it('should give up on a URL which does not respond', async () => {
        jest.useFakeTimers();
        audio.play.mockReturnValue(new Promise(() => undefined));

        const playing = player.playAsync(['http://one']);
        await jest.advanceTimersByTimeAsync(10000);
        await playing;

        expect(statuses[statuses.length - 1]).toEqual('failed');
    });

    it('should let a newer request cancel an older one', async () => {
        let rejectFirst: (e: Error) => void = () => undefined;
        audio.play.mockReturnValueOnce(new Promise((_, reject) => (rejectFirst = reject)));

        const first = player.playAsync(['http://one', 'http://two']);
        const second = player.playAsync(['http://three']);
        rejectFirst(new Error('aborted'));
        await Promise.all([first, second]);

        expect(audio.src).toEqual('http://three');
        expect(audio.play).toHaveBeenCalledTimes(2);
        expect(statuses[statuses.length - 1]).toEqual('playing');
    });

    it('should stay stopped when stopped while connecting', async () => {
        let resolvePlay: () => void = () => undefined;
        audio.play.mockReturnValueOnce(new Promise<void>((resolve) => (resolvePlay = resolve)));

        const playing = player.playAsync(['http://one']);
        player.stop();
        resolvePlay();
        await playing;

        expect(statuses[statuses.length - 1]).toEqual('stopped');
        expect(audio.src).toEqual('');
    });

    it('should reconnect a limited number of times when the stream is lost', async () => {
        await player.playAsync(['http://one']);

        for (let i = 0; i < 4; i++) {
            audio.onended?.();
            await flushAsync();
        }

        expect(audio.play).toHaveBeenCalledTimes(4);
        expect(statuses[statuses.length - 1]).toEqual('failed');
    });

    it('should keep reconnecting a stream which played for a while before it was lost', async () => {
        jest.useFakeTimers();
        await player.playAsync(['http://one']);

        for (let i = 0; i < 6; i++) {
            await jest.advanceTimersByTimeAsync(60000);
            audio.onended?.();
            await jest.advanceTimersByTimeAsync(0);
        }

        expect(statuses[statuses.length - 1]).toEqual('playing');
    });

    it('should set a logarithmic volume', () => {
        player.setVolume(0);
        expect(audio.volume).toEqual(0);

        player.setVolume(1);
        expect(audio.volume).toBeCloseTo(1);
    });

    it('should reconnect a stream which stops progressing', async () => {
        jest.useFakeTimers();
        isStalled = true;
        await player.playAsync(['http://one']);

        await jest.advanceTimersByTimeAsync(15000);

        expect(audio.play).toHaveBeenCalledTimes(2);
        player.stop();
    });
});
