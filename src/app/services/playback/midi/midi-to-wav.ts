import type { BasicMIDI, BasicSoundBank } from 'spessasynth_core';
import { yieldToEventLoopAsync } from '../alac/alac-to-wav';

// MIDI files contain notes instead of audio, so they are synthesized using a General MIDI SoundFont.
const SOUND_FONT_URL = 'assets/soundfonts/GeneralUser-GS.sf3';

const SAMPLE_RATE = 44100;
const CHANNELS = 2;
const BYTES_PER_SAMPLE = 2;
// The synthesizer updates its modulators once per block, so blocks must be small
const BLOCK_SIZE = 128;
const BLOCKS_PER_YIELD = 256;
// Lets the last notes ring out. Must match the duration reported by the metadata reader.
const TAIL_SECONDS = 2;
// Protects against files which would fill up the memory
const MAX_DURATION_SECONDS = 60 * 60;

let soundBankPromise: Promise<BasicSoundBank> | undefined;

export async function midiToWavAsync(data: Uint8Array, onProgress?: (percentage: number) => void): Promise<Uint8Array[]> {
    // Loaded on demand, so it doesn't slow down the start of the application
    const { BasicMIDI, SpessaSynthProcessor, SpessaSynthSequencer } = await import('spessasynth_core');
    const midi: BasicMIDI = BasicMIDI.fromArrayBuffer(data.slice().buffer);

    if (midi.duration > MAX_DURATION_SECONDS) {
        throw new Error(`MIDI file is too long: ${midi.duration} seconds`);
    }

    const synthesizer = new SpessaSynthProcessor(SAMPLE_RATE, { eventsEnabled: false });
    synthesizer.soundBankManager.addSoundBank(await loadSoundBankAsync(), 'main');
    await synthesizer.ready;

    const sequencer = new SpessaSynthSequencer(synthesizer);
    // Keep the silence at the start, so the duration matches the file
    sequencer.skipToFirstNoteOn = false;
    sequencer.loadNewSongList([midi]);
    sequencer.play();

    const numberOfSamples: number = Math.ceil(SAMPLE_RATE * (midi.duration + TAIL_SECONDS));
    // Rendered as floating point first, because the synthesizer can exceed the maximum volume
    const rendered = new Float32Array(numberOfSamples * CHANNELS);
    let peak = 1;
    const left = new Float32Array(BLOCK_SIZE);
    const right = new Float32Array(BLOCK_SIZE);

    for (let start = 0, block = 0; start < numberOfSamples; start += BLOCK_SIZE, block++) {
        const count: number = Math.min(BLOCK_SIZE, numberOfSamples - start);
        // The synthesizer adds to the buffers
        left.fill(0);
        right.fill(0);
        sequencer.processTick();
        synthesizer.process(left, right, 0, count);

        for (let i = 0; i < count; i++) {
            rendered[(start + i) * CHANNELS] = left[i];
            rendered[(start + i) * CHANNELS + 1] = right[i];
            peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
        }

        // Keeps the application responsive
        if (block % BLOCKS_PER_YIELD === BLOCKS_PER_YIELD - 1) {
            onProgress?.(Math.floor((start / numberOfSamples) * 100));
            await yieldToEventLoopAsync();
        }
    }

    // Songs which are too loud are turned down as a whole to prevent distortion. Others keep their volume.
    const samples = new Int16Array(rendered.length);

    for (let i = 0; i < rendered.length; i++) {
        samples[i] = Math.round((rendered[i] / peak) * 32767);
    }

    return [createWavHeader(samples.byteLength), new Uint8Array(samples.buffer)];
}

// The SoundFont is large, so it is loaded once and only when a MIDI file is played
function loadSoundBankAsync(): Promise<BasicSoundBank> {
    soundBankPromise ??= fetch(SOUND_FONT_URL)
        .then((response) => response.arrayBuffer())
        .then(async (buffer) => (await import('spessasynth_core')).SoundBankLoader.fromArrayBuffer(buffer))
        .catch((e: unknown) => {
            soundBankPromise = undefined;
            throw e;
        });

    return soundBankPromise;
}

function createWavHeader(dataLength: number): Uint8Array {
    const header = new Uint8Array(44);
    const view = new DataView(header.buffer);
    const writeText = (offset: number, text: string): void => header.set(new TextEncoder().encode(text), offset);

    writeText(0, 'RIFF');
    view.setUint32(4, 36 + dataLength, true);
    writeText(8, 'WAVE');
    writeText(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, CHANNELS, true);
    view.setUint32(24, SAMPLE_RATE, true);
    view.setUint32(28, SAMPLE_RATE * CHANNELS * BYTES_PER_SAMPLE, true);
    view.setUint16(32, CHANNELS * BYTES_PER_SAMPLE, true);
    view.setUint16(34, BYTES_PER_SAMPLE * 8, true);
    writeText(36, 'data');
    view.setUint32(40, dataLength, true);

    return header;
}
