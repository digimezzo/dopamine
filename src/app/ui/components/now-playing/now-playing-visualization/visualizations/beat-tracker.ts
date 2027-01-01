/** Follows the tempo of the music, so that movements stay in step instead of only reacting to each kick. */
export class BeatTracker {
    /** Number of beats so far, the fraction is the position within the current beat */
    public position: number = 0;

    private period: number = 0.5;
    private sinceBeat: number = 0;
    private usualBass: number = 0;
    private intervals: number[] = [];

    public update(bass: number, elapsed: number): void {
        this.sinceBeat += elapsed;
        this.position += elapsed / this.period;

        const isBeat: boolean = bass - this.usualBass > 0.06 && this.sinceBeat > 0.3;
        this.usualBass += (bass - this.usualBass) * (1 - Math.exp(-elapsed / 0.4));

        if (!isBeat) {
            return;
        }

        // Longer gaps are breaks in the music, not the tempo
        if (this.sinceBeat < 0.85) {
            this.intervals = [...this.intervals.slice(-7), this.sinceBeat];
            this.period = [...this.intervals].sort((a, b) => a - b)[Math.floor(this.intervals.length / 2)];
        }

        this.sinceBeat = 0;
        // Gently pull towards the beat, which avoids jumps
        this.position += (Math.round(this.position) - this.position) * 0.3;
    }

    public get beatsPerMinute(): number {
        return 60 / this.period;
    }
}
