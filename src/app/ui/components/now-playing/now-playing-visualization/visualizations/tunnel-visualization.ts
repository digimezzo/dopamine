import { fadeBehindTitle } from './fade-behind-title';
import { Visualization, VisualizationFrame } from './visualization';

const sides: number = 12;
const ringCount: number = 14;

interface Point {
    x: number;
    y: number;
}

/**
 * A flight through a tunnel of straight lines. Every corner follows its own part of the sound,
 * bass at the top and highs at the bottom, and the album cover waits at the far end.
 */
export class TunnelVisualization implements Visualization {
    public readonly id: string = 'tunnel';
    public readonly name: string = 'visualization-tunnel';

    // Between 0 and 1: how far the rings have moved towards the next one
    private travel: number = 0;
    // Which of the alternating rings is in front
    private passed: number = 0;
    private angle: number = 0;
    private usualBass: number = 0;
    private pulse: number = 0;
    private loudest: number = 0;
    private readonly averages: number[] = new Array<number>(sides / 2 + 1).fill(0);

    public draw(frame: VisualizationFrame): void {
        const { context, width, height, contentBottom, bass, colors, reduceMotion } = frame;

        this.advance(frame);

        const centerX: number = width / 2;
        const centerY: number = (46 + contentBottom) / 2;
        const strength: number = reduceMotion ? 0 : Math.min(1, bass * 0.6 + this.pulse);
        const coverRadius: number = Math.max(20, Math.min(width, height) * 0.12) * (1 + strength * 0.12);
        const levels: number[] = this.cornerLevels(frame);

        // From far to near
        const rings: Point[][] = [];

        for (let ring: number = 0; ring < ringCount; ring++) {
            const position: number = (ring + this.travel) / ringCount;
            const radius: number = (coverRadius * 1.25) / (1 - 0.93 * position);
            const points: Point[] = [];

            for (let corner: number = 0; corner < sides; corner++) {
                const angle: number = (corner / sides) * Math.PI * 2 - Math.PI / 2 + this.angle + position * 0.6; // the twist
                const level: number = levels[corner <= sides / 2 ? corner : sides - corner];
                // On a beat every other corner juts out, turning the ring into a star
                const kick: number = corner % 2 === 0 && !reduceMotion ? this.pulse * 0.28 : 0;
                const distance: number = radius * (1 + level * 0.65 + kick);

                points.push({ x: centerX + Math.cos(angle) * distance, y: centerY + Math.sin(angle) * distance });
            }

            rings.push(points);
        }

        context.lineCap = 'round';
        context.lineJoin = 'round';

        for (let ring: number = 0; ring < ringCount; ring++) {
            const position: number = (ring + this.travel) / ringCount;
            // Every other ring lights up on the beat, which makes the movement easy to follow
            const isAccented: boolean = (ring + this.passed) % 2 === 0;

            context.strokeStyle = colors[isAccented ? 0 : colors.length - 1];
            context.globalAlpha = Math.min(1, 0.1 + position * 0.75 + (isAccented ? strength * 0.4 : 0));
            context.lineWidth = 1 + position * 2 + (isAccented ? strength * 2 : 0);
            context.beginPath();
            rings[ring].forEach((point: Point, i: number) =>
                i === 0 ? context.moveTo(point.x, point.y) : context.lineTo(point.x, point.y),
            );
            context.closePath();
            context.stroke();

            if (ring === ringCount - 1) {
                continue;
            }

            // The straight lines along the walls, towards the next ring
            context.strokeStyle = colors[Math.min(1, colors.length - 1)];
            context.globalAlpha = 0.08 + position * 0.45;
            context.lineWidth = 1 + position;
            context.beginPath();

            for (let corner: number = 0; corner < sides; corner++) {
                context.moveTo(rings[ring][corner].x, rings[ring][corner].y);
                context.lineTo(rings[ring + 1][corner].x, rings[ring + 1][corner].y);
            }

            context.stroke();
        }

        context.globalAlpha = 1;
        frame.drawArtwork(centerX, centerY, coverRadius);
        fadeBehindTitle(frame);
    }

    private advance({ elapsed, bass, mids, isPaused, reduceMotion }: VisualizationFrame): void {
        const beat: number = Math.min(1, Math.max(0, bass - this.usualBass) * 5);
        this.usualBass += (bass - this.usualBass) * (1 - Math.exp(-elapsed / 0.6));
        this.pulse = Math.max(beat, this.pulse * Math.exp(-elapsed / 0.2));

        if (isPaused || reduceMotion) {
            return;
        }

        // Faster when the music is heavier
        this.travel += elapsed * (1.2 + bass * 4 + this.pulse * 3);
        this.angle += elapsed * (0.04 + mids * 0.25);

        while (this.travel >= 1) {
            this.travel -= 1;
            this.passed = (this.passed + 1) % 2;
        }
    }

    // One level for each corner from the top to the bottom. Raises the contrast, and makes whatever just got louder spike.
    private cornerLevels({ bands, elapsed }: VisualizationFrame): number[] {
        this.loudest = Math.max(0.35, this.loudest - elapsed * 0.1, ...bands);

        return this.averages.map((average: number, corner: number) => {
            const from: number = Math.floor((corner / this.averages.length) * bands.length);
            const to: number = Math.floor(((corner + 1) / this.averages.length) * bands.length);
            let peak: number = 0;

            for (let i: number = from; i < to; i++) {
                peak = Math.max(peak, bands[i]);
            }

            const rise: number = Math.max(0, peak - average);
            this.averages[corner] = average + (peak - average) * (1 - Math.exp(-elapsed / 0.6));

            return Math.min(1, Math.pow(peak / this.loudest, 3) * 0.65 + rise * 2);
        });
    }
}
