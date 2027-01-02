import { BeatTracker } from './beat-tracker';

describe('BeatTracker', () => {
    it('should find the tempo of a regular beat', () => {
        const tracker: BeatTracker = new BeatTracker();

        for (let frame: number = 0; frame < 600; frame++) {
            tracker.update(frame % 24 < 3 ? 0.6 : 0.05, 1 / 60);
        }

        expect(tracker.beatsPerMinute).toBeCloseTo(150, 0);
    });
});
