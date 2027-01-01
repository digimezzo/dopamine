import { Visualization, VisualizationFrame } from './visualization';

const rowCount: number = 24;
const rowsPerSecond: number = 12;
const columnWidth: number = 5;

/**
 * A landscape made of the music: the nearest ridge follows the sound live, and every ridge behind it is an earlier
 * moment of the song which drifts towards the album cover rising behind the mountains.
 */
export class HorizonVisualization implements Visualization {
    public readonly id: string = 'horizon';
    public readonly name: string = 'visualization-horizon';

    // Earlier moments of the song, newest (nearest) first
    private rows: Float32Array[] = Array.from({ length: rowCount }, () => new Float32Array(64));
    private scroll: number = 0;

    // The current sound, reshaped to make the peaks stand out
    private readonly live: Float32Array = new Float32Array(64);
    private readonly average: Float32Array = new Float32Array(64);
    private loudest: number = 0;
    private usualBass: number = 0;
    // Jumps to 1 on a beat and fades out
    private pulse: number = 0;

    public draw(frame: VisualizationFrame): void {
        this.emphasize(frame);
        this.advance(frame);

        const { context, width, height, inset, contentBottom } = frame;
        const top: number = 46;
        const horizon: number = top + (contentBottom - top) * 0.66;
        const floor: number = height - inset;
        const columns: number = Math.ceil(width / columnWidth) + 1;

        // Ridges are computed from near to far. A point is only visible when it sticks out above everything in front of it.
        const skyline: Float32Array = new Float32Array(columns).fill(height);
        const ridges: { y: Float32Array; visible: Uint8Array; depth: number }[] = [];

        for (let row: number = rowCount - 1; row >= 0; row--) {
            const depth: number = (row + 1 - this.scroll) / rowCount;
            const isLive: boolean = row === rowCount - 1;
            const levels: Float32Array = isLive ? this.live : this.rows[rowCount - 2 - row];
            // The whole landscape jumps along with the beat
            const beat: number = frame.reduceMotion ? 1 : 1 + frame.bass * 0.2;
            const ground: number = horizon + Math.pow(depth, 2) * (floor - horizon) * 1.08; // the nearest ridges leave the screen
            const y: Float32Array = new Float32Array(columns);
            const visible: Uint8Array = new Uint8Array(columns);

            for (let column: number = 0; column < columns; column++) {
                const x: number = column * columnWidth;
                // Position in the landscape: -1 and 1 are the sides of the window at the nearest ridge
                const across: number = (x - width / 2) / ((width / 2) * (0.45 + 0.55 * depth));
                y[column] = ground - this.elevation(levels, across) * beat * (horizon - top) * (0.22 + 0.4 * depth);
                visible[column] = y[column] <= skyline[column] ? 1 : 0;
                skyline[column] = Math.min(skyline[column], y[column]);
            }

            ridges.push({ y, visible, depth });
        }

        this.drawStars(frame, horizon);
        this.drawSun(frame, horizon, top, skyline);
        this.drawRidges(frame, ridges);
        context.globalAlpha = 1;
        this.fadeBehindTitle(frame);
    }

    private advance({ elapsed, isPaused, reduceMotion }: VisualizationFrame): void {
        if (isPaused) {
            return;
        }

        this.scroll += elapsed * rowsPerSecond;

        while (this.scroll >= 1) {
            this.scroll -= 1;
            this.rows.pop();
            this.rows.unshift(Float32Array.from(this.live));
        }

        if (reduceMotion) {
            this.scroll = Math.min(this.scroll, 0.999);
        }
    }

    // Music mostly differs little between frequencies. Raise the contrast, and make whatever just got louder spike.
    private emphasize({ bands, elapsed }: VisualizationFrame): void {
        // Follows the volume of the song, so that quiet songs have mountains too
        this.loudest = Math.max(0.35, this.loudest - elapsed * 0.1, ...bands);

        for (let i: number = 0; i < bands.length; i++) {
            const contrast: number = Math.pow(bands[i] / this.loudest, 3);
            const rise: number = Math.max(0, bands[i] - this.average[i]);

            this.live[i] = Math.min(1, contrast * 0.65 + rise * 2);
            this.average[i] += (bands[i] - this.average[i]) * (1 - Math.exp(-elapsed / 0.6));
        }
    }

    // A flat valley in the middle, with the bass next to it and the highs towards the sides
    private elevation(bands: Float32Array, across: number): number {
        const distance: number = Math.abs(across);
        const slope: number = Math.min(1, Math.max(0, distance - 0.16) * 6);
        const position: number = Math.min(1, Math.max(0, (distance - 0.18) / 0.9)) * (bands.length - 1);
        const band: number = Math.floor(position);
        const next: number = Math.min(bands.length - 1, band + 1);
        const level: number = bands[band] + (bands[next] - bands[band]) * (position - band);
        // Some relief, so that there is still a landscape in silence
        const relief: number = 0.05 + 0.04 * Math.sin(across * 11) * Math.sin(across * 5.3 + 1);

        return slope * (relief + level * 0.8);
    }

    private drawStars({ context, width, highs, colors }: VisualizationFrame, horizon: number): void {
        for (let i: number = 0; i < 90; i++) {
            // Fixed pseudo random positions
            const x: number = ((i * 0.618034) % 1) * width;
            const y: number = ((i * 0.754877) % 1) * horizon * 0.85;

            context.globalAlpha = 0.15 + (i % 3 === 0 ? highs : highs * 0.3);
            context.fillStyle = colors[i % colors.length];
            context.fillRect(x, y, 2, 2);
        }

        context.globalAlpha = 1;
    }

    private drawSun(frame: VisualizationFrame, horizon: number, top: number, skyline: Float32Array): void {
        const { context, width, colors, bass, reduceMotion } = frame;
        // The last limit leaves room above the cover for the circles
        const baseRadius: number = Math.max(20, Math.min(width * 0.18, (horizon - top) * 0.47, (horizon - 8) / 2.6));
        // How much the bass stands out is what is felt as the beat, more than how loud it is
        const beat: number = Math.min(1, Math.max(0, bass - this.usualBass) * 5);
        this.usualBass += (bass - this.usualBass) * (1 - Math.exp(-frame.elapsed / 0.6));
        this.pulse = Math.max(beat, this.pulse * Math.exp(-frame.elapsed / 0.22));

        const strength: number = reduceMotion ? 0 : Math.min(1, bass * 0.6 + this.pulse);
        const radius: number = baseRadius * (1 + strength * 0.08);
        const x: number = width / 2;
        const y: number = horizon - baseRadius * 0.92;

        context.save();

        // Only what is above the mountains can be seen
        context.beginPath();
        context.moveTo(0, 0);
        skyline.forEach((skylineY: number, column: number) => context.lineTo(column * columnWidth, skylineY));
        context.lineTo(skyline.length * columnWidth, 0);
        context.clip();

        context.strokeStyle = colors[0];
        context.lineWidth = 1 + strength * 1.5;

        // The outer circle stops short of the top of the window, the others are spaced out in between
        const outerRadius: number = Math.max(radius, Math.min(radius * (1 + 4 * (0.07 + strength * 0.11)), y - 6));

        for (let halo: number = 1; halo <= 4; halo++) {
            context.globalAlpha = (0.12 + strength * 0.55) / (1 + (halo - 1) * 0.6);
            context.beginPath();
            context.arc(x, y, radius + ((outerRadius - radius) * halo) / 4, 0, Math.PI * 2);
            context.stroke();
        }

        context.globalAlpha = 1;
        frame.drawArtwork(x, y, radius);
        context.restore();
    }

    private drawRidges({ context, colors }: VisualizationFrame, ridges: { y: Float32Array; visible: Uint8Array; depth: number }[]): void {
        context.lineCap = 'round';
        context.lineJoin = 'round';

        for (const ridge of ridges) {
            context.globalAlpha = Math.min(1, 0.12 + ridge.depth);
            context.strokeStyle = colors[Math.min(colors.length - 1, Math.floor((1 - ridge.depth) * colors.length))];
            context.lineWidth = 1 + ridge.depth * 1.5;
            context.beginPath();

            let isDrawing: boolean = false;

            for (let column: number = 0; column < ridge.y.length; column++) {
                const x: number = column * columnWidth;

                // Also draw the step towards a hidden neighbour, so that steep slopes don't break up into dashes
                const isVisible: boolean =
                    ridge.visible[column] === 1 || ridge.visible[column - 1] === 1 || ridge.visible[column + 1] === 1;

                if (isVisible) {
                    if (isDrawing) {
                        context.lineTo(x, ridge.y[column]);
                    } else {
                        context.moveTo(x, ridge.y[column]);
                    }

                    isDrawing = true;
                } else {
                    isDrawing = false;
                }
            }

            context.stroke();
        }
    }

    // Keeps the title of the song readable. The soft edge avoids a visible shape in the landscape.
    private fadeBehindTitle({ context, width, contentBottom }: VisualizationFrame): void {
        context.save();
        context.globalCompositeOperation = 'destination-out';
        context.translate(width / 2, contentBottom + 36);
        context.scale(3, 1);

        const fade: CanvasGradient = context.createRadialGradient(0, 0, 0, 0, 0, 55);
        fade.addColorStop(0, 'rgba(0, 0, 0, 0.7)');
        fade.addColorStop(0.5, 'rgba(0, 0, 0, 0.45)');
        fade.addColorStop(1, 'rgba(0, 0, 0, 0)');
        context.fillStyle = fade;
        context.fillRect(-55, -55, 110, 110);
        context.restore();
    }
}
