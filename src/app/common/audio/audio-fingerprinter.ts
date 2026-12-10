import { Injectable } from '@angular/core';
import { FileAccessBase } from '../io/file-access.base';
import type { MainModule } from '@unimusic/chromaprint/dist/chromaprint.js';
import { AudioFingerprint } from './audio-fingerprint';

/**
 * Calculates the Chromaprint fingerprint AcoustID expects, as fpcalc does: from the first 120 seconds of the audio.
 */
@Injectable()
export class AudioFingerprinter {
    // Chromaprint works on 11025 Hz mono internally: decode straight to that so it has nothing to resample.
    public static readonly sampleRate: number = 11025;
    public static readonly maximumDurationInSeconds: number = 120;
    private static readonly chromaprintAlgorithm: number = 1; // CHROMAPRINT_ALGORITHM_DEFAULT (TEST2), the one AcoustID uses

    private chromaprint: Promise<MainModule> | undefined;

    public constructor(private fileAccess: FileAccessBase) {}

    public async calculateFingerprintAsync(audioFilePath: string): Promise<AudioFingerprint> {
        const fileContent: Buffer = await this.fileAccess.getFileContentAsBufferAsync(audioFilePath);
        const audioBuffer: AudioBuffer = await this.decodeAsync(fileContent);
        const samples: Int16Array = AudioFingerprinter.toMonoPcm(audioBuffer);

        return new AudioFingerprint(this.fingerprint(await this.getChromaprintAsync(), samples), audioBuffer.duration);
    }

    private async decodeAsync(fileContent: Buffer): Promise<AudioBuffer> {
        // An OfflineAudioContext decodes without opening an audio output device. It resamples to its own sample rate.
        const context = new OfflineAudioContext(1, 1, AudioFingerprinter.sampleRate);
        const arrayBuffer: ArrayBuffer = fileContent.buffer.slice(
            fileContent.byteOffset,
            fileContent.byteOffset + fileContent.byteLength,
        ) as ArrayBuffer;

        return context.decodeAudioData(arrayBuffer);
    }

    public static toMonoPcm(audioBuffer: AudioBuffer): Int16Array {
        const length: number = Math.min(audioBuffer.length, AudioFingerprinter.maximumDurationInSeconds * audioBuffer.sampleRate);
        const channels: Float32Array[] = [];

        for (let channel = 0; channel < audioBuffer.numberOfChannels; channel++) {
            channels.push(audioBuffer.getChannelData(channel));
        }

        const samples = new Int16Array(length);

        for (let i = 0; i < length; i++) {
            let sum: number = 0;

            for (const channelData of channels) {
                sum += channelData[i];
            }

            const sample: number = Math.max(-1, Math.min(1, sum / channels.length));
            samples[i] = Math.round(sample * 32767);
        }

        return samples;
    }

    private fingerprint(chromaprint: MainModule, samples: Int16Array): string {
        if (samples.length === 0) {
            throw new Error('The audio file contains no audio to fingerprint');
        }

        const context: number = chromaprint._chromaprint_new(AudioFingerprinter.chromaprintAlgorithm);

        if (context === 0) {
            throw new Error('Could not create a Chromaprint context');
        }

        const samplesPointer: number = chromaprint._malloc(samples.length * Int16Array.BYTES_PER_ELEMENT);
        const fingerprintPointerPointer: number = chromaprint._malloc(4);

        try {
            (chromaprint.HEAP16 as Int16Array).set(samples, samplesPointer / Int16Array.BYTES_PER_ELEMENT);

            // Chromaprint's functions return 0 on failure.
            if (
                chromaprint._chromaprint_start(context, AudioFingerprinter.sampleRate, 1) === 0 ||
                chromaprint._chromaprint_feed(context, samplesPointer, samples.length) === 0 ||
                chromaprint._chromaprint_finish(context) === 0 ||
                chromaprint._chromaprint_get_fingerprint(context, fingerprintPointerPointer) === 0
            ) {
                throw new Error('Chromaprint could not calculate the fingerprint');
            }

            const fingerprintPointer: number = (chromaprint.HEAP32 as Int32Array)[fingerprintPointerPointer / 4];

            try {
                return chromaprint.UTF8ToString(fingerprintPointer);
            } finally {
                chromaprint._free(fingerprintPointer);
            }
        } finally {
            chromaprint._free(fingerprintPointerPointer);
            chromaprint._free(samplesPointer);
            chromaprint._chromaprint_free(context);
        }
    }

    // Load the Emscripten module directly, not the package's entry point: that one fetches the .wasm from next to the
    // script, which Emscripten refuses for file:// URLs (a packaged Dopamine). The .wasm is inlined by angular.webpack.js.
    private getChromaprintAsync(): Promise<MainModule> {
        this.chromaprint ??= Promise.all([
            import('@unimusic/chromaprint/dist/chromaprint.js'),
            import('@unimusic/chromaprint/dist/chromaprint.wasm'),
        ]).then(([module, wasm]) => module.default({ wasmBinary: Buffer.from(wasm.default.split(',')[1], 'base64') }));

        return this.chromaprint;
    }
}
