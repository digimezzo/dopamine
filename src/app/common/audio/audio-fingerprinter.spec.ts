import { IMock, Mock } from 'typemoq';
import { AudioFingerprinter } from './audio-fingerprinter';
import { AudioFingerprint } from './audio-fingerprint';
import { FileAccessBase } from '../io/file-access.base';

// A stand-in for the Emscripten Chromaprint module: real heaps, scripted results.
const chromaprintMock = {
    HEAP16: new Int16Array(4096),
    HEAP32: new Int32Array(2048),
    nextPointer: 64,
    _malloc: jest.fn(),
    _free: jest.fn(),
    _chromaprint_new: jest.fn(),
    _chromaprint_start: jest.fn(),
    _chromaprint_feed: jest.fn(),
    _chromaprint_finish: jest.fn(),
    _chromaprint_get_fingerprint: jest.fn(),
    _chromaprint_free: jest.fn(),
    UTF8ToString: jest.fn(),
};
const chromaprintFactoryMock = jest.fn();

jest.mock('@unimusic/chromaprint/dist/chromaprint.js', () => ({ __esModule: true, default: chromaprintFactoryMock }));
jest.mock('@unimusic/chromaprint/dist/chromaprint.wasm', () => ({
    __esModule: true,
    default: 'data:application/wasm;base64,AGFzbQEAAAA=',
}));

function createAudioBuffer(channels: number[][], sampleRate: number = AudioFingerprinter.sampleRate): AudioBuffer {
    return {
        numberOfChannels: channels.length,
        length: channels[0].length,
        sampleRate: sampleRate,
        duration: channels[0].length / sampleRate,
        getChannelData: (channel: number) => Float32Array.from(channels[channel]),
    } as unknown as AudioBuffer;
}

describe('AudioFingerprinter', () => {
    let fileAccessMock: IMock<FileAccessBase>;
    let decodeAudioDataMock: jest.Mock;
    let offlineAudioContextMock: jest.Mock;
    let originalOfflineAudioContext: unknown;

    beforeEach(() => {
        jest.clearAllMocks();
        chromaprintMock.nextPointer = 64;
        chromaprintMock._malloc.mockImplementation((size: number) => {
            const pointer = chromaprintMock.nextPointer;
            chromaprintMock.nextPointer += size + (8 - (size % 8));
            return pointer;
        });
        chromaprintMock._chromaprint_new.mockReturnValue(1);
        chromaprintMock._chromaprint_start.mockReturnValue(1);
        chromaprintMock._chromaprint_feed.mockReturnValue(1);
        chromaprintMock._chromaprint_finish.mockReturnValue(1);
        chromaprintMock._chromaprint_get_fingerprint.mockImplementation((context: number, pointerPointer: number) => {
            chromaprintMock.HEAP32[pointerPointer / 4] = 4000;
            return 1;
        });
        chromaprintMock.UTF8ToString.mockReturnValue('AQADtFoi');
        chromaprintFactoryMock.mockResolvedValue(chromaprintMock);

        fileAccessMock = Mock.ofType<FileAccessBase>();
        fileAccessMock
            .setup((x) => x.getFileContentAsBufferAsync('/music/track.mp3'))
            .returns(() => Promise.resolve(Buffer.from([1, 2, 3])));

        decodeAudioDataMock = jest.fn();
        offlineAudioContextMock = jest.fn().mockImplementation(() => ({ decodeAudioData: decodeAudioDataMock }));
        originalOfflineAudioContext = (global as Record<string, unknown>).OfflineAudioContext;
        (global as Record<string, unknown>).OfflineAudioContext = offlineAudioContextMock;
    });

    afterEach(() => {
        (global as Record<string, unknown>).OfflineAudioContext = originalOfflineAudioContext;
    });

    describe('toMonoPcm', () => {
        it('should average the channels into one and scale to 16-bit', () => {
            // Arrange
            const audioBuffer = createAudioBuffer([
                [1, 0.5, -1],
                [1, -0.5, 0],
            ]);

            // Act
            const samples: Int16Array = AudioFingerprinter.toMonoPcm(audioBuffer);

            // Assert
            expect(Array.from(samples)).toEqual([32767, 0, -16383]);
        });

        it('should clip samples outside the [-1, 1] range', () => {
            // Arrange
            const audioBuffer = createAudioBuffer([[2, -3]]);

            // Act
            const samples: Int16Array = AudioFingerprinter.toMonoPcm(audioBuffer);

            // Assert
            expect(Array.from(samples)).toEqual([32767, -32767]);
        });

        it('should keep only the first 120 seconds, whatever the number of channels', () => {
            // Arrange
            const sampleRate = 10;
            const frames = 200 * sampleRate;
            const audioBuffer = createAudioBuffer([new Array(frames).fill(0.5), new Array(frames).fill(0.5)], sampleRate);

            // Act
            const samples: Int16Array = AudioFingerprinter.toMonoPcm(audioBuffer);

            // Assert
            expect(samples.length).toEqual(120 * sampleRate);
        });
    });

    describe('calculateFingerprintAsync', () => {
        it('should decode at 11025 Hz and fingerprint the mono samples with the default algorithm', async () => {
            // Arrange
            decodeAudioDataMock.mockResolvedValue(createAudioBuffer([[0.5, -0.5, 0.25]]));
            const fingerprinter = new AudioFingerprinter(fileAccessMock.object);

            // Act
            const result: AudioFingerprint = await fingerprinter.calculateFingerprintAsync('/music/track.mp3');

            // Assert
            expect(result.fingerprint).toEqual('AQADtFoi');
            expect(result.durationInSeconds).toBeCloseTo(3 / 11025);
            expect(offlineAudioContextMock).toHaveBeenCalledWith(1, 1, 11025);
            expect(chromaprintFactoryMock).toHaveBeenCalledWith({ wasmBinary: expect.any(Buffer) });
            expect(chromaprintMock._chromaprint_new).toHaveBeenCalledWith(1);
            expect(chromaprintMock._chromaprint_start).toHaveBeenCalledWith(1, 11025, 1);
            const [, samplesPointer, sampleCount] = chromaprintMock._chromaprint_feed.mock.calls[0] as number[];
            expect(sampleCount).toEqual(3);
            expect(Array.from(chromaprintMock.HEAP16.slice(samplesPointer / 2, samplesPointer / 2 + 3))).toEqual([16384, -16383, 8192]);
            expect(chromaprintMock.UTF8ToString).toHaveBeenCalledWith(4000);
        });

        it('should free the fingerprint, the buffers and the context', async () => {
            // Arrange
            decodeAudioDataMock.mockResolvedValue(createAudioBuffer([[0.5]]));
            const fingerprinter = new AudioFingerprinter(fileAccessMock.object);

            // Act
            await fingerprinter.calculateFingerprintAsync('/music/track.mp3');

            // Assert
            expect(chromaprintMock._free).toHaveBeenCalledWith(4000);
            expect(chromaprintMock._free).toHaveBeenCalledTimes(3);
            expect(chromaprintMock._chromaprint_free).toHaveBeenCalledWith(1);
        });

        it('should load Chromaprint only once', async () => {
            // Arrange
            decodeAudioDataMock.mockResolvedValue(createAudioBuffer([[0.5]]));
            const fingerprinter = new AudioFingerprinter(fileAccessMock.object);

            // Act
            await fingerprinter.calculateFingerprintAsync('/music/track.mp3');
            await fingerprinter.calculateFingerprintAsync('/music/track.mp3');

            // Assert
            expect(chromaprintFactoryMock).toHaveBeenCalledTimes(1);
        });

        it('should reject, and still free the context, when Chromaprint fails', async () => {
            // Arrange
            decodeAudioDataMock.mockResolvedValue(createAudioBuffer([[0.5]]));
            chromaprintMock._chromaprint_finish.mockReturnValue(0);
            const fingerprinter = new AudioFingerprinter(fileAccessMock.object);

            // Act & Assert
            await expect(fingerprinter.calculateFingerprintAsync('/music/track.mp3')).rejects.toThrow(
                'Chromaprint could not calculate the fingerprint',
            );
            expect(chromaprintMock._chromaprint_free).toHaveBeenCalledWith(1);
        });

        it('should reject when the file holds no audio', async () => {
            // Arrange
            decodeAudioDataMock.mockResolvedValue(createAudioBuffer([[]]));
            const fingerprinter = new AudioFingerprinter(fileAccessMock.object);

            // Act & Assert
            await expect(fingerprinter.calculateFingerprintAsync('/music/track.mp3')).rejects.toThrow(
                'The audio file contains no audio to fingerprint',
            );
        });

        it('should reject when the audio cannot be decoded', async () => {
            // Arrange
            decodeAudioDataMock.mockRejectedValue(new Error('Unable to decode audio data'));
            const fingerprinter = new AudioFingerprinter(fileAccessMock.object);

            // Act & Assert
            await expect(fingerprinter.calculateFingerprintAsync('/music/track.mp3')).rejects.toThrow('Unable to decode audio data');
        });
    });
});
