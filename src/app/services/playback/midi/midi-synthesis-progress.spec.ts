import { MidiSynthesisProgress } from './midi-synthesis-progress';

describe('MidiSynthesisProgress', () => {
    it('should only report the synthesis which is waited for', () => {
        // Arrange
        let progress: number | undefined;
        MidiSynthesisProgress.progress$.subscribe((x) => (progress = x));

        // Act, Assert
        MidiSynthesisProgress.report('preloaded.mid', 10);
        expect(progress).toBeUndefined();

        MidiSynthesisProgress.waitFor('preloaded.mid');
        expect(progress).toEqual(10);

        MidiSynthesisProgress.waitFor('other.mp3');
        expect(progress).toBeUndefined();

        MidiSynthesisProgress.waitFor('preloaded.mid');
        MidiSynthesisProgress.finish('preloaded.mid');
        expect(progress).toBeUndefined();

        MidiSynthesisProgress.report('preloaded.mid', 0);
        expect(progress).toBeUndefined();
        MidiSynthesisProgress.finish('preloaded.mid');
    });
});
