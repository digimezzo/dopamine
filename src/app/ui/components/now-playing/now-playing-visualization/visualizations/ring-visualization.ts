import { Visualization, VisualizationFrame } from './visualization';

interface Spark {
    angle: number;
    distance: number;
    life: number;
    color: string;
}

export class RingVisualization implements Visualization {
    public readonly id: string = 'ring';
    public readonly name: string = 'visualization-ring';

    private sparks: Spark[] = [];
    private phase: number = 0;

    public draw(frame: VisualizationFrame): void {
        // The cover and its ring live between the title bar and the title of the song
        const top: number = 46;
        const centerX: number = frame.width / 2;
        const centerY: number = (top + frame.contentBottom) / 2;
        const baseRadius: number = Math.max(20, Math.min(frame.width * 0.2, ((frame.contentBottom - top) / 2 - 10) / 1.75));
        const radius: number = baseRadius * (1 + (frame.reduceMotion ? 0 : frame.bass * 0.08));

        if (!frame.isPaused && !frame.reduceMotion) {
            this.phase += frame.elapsed * (0.4 + frame.mids * 1.6);
        }

        this.drawWaves(frame);
        this.drawRing(frame, centerX, centerY, radius);
        this.drawSparks(frame, centerX, centerY, radius);
        frame.drawArtwork(centerX, centerY, radius);
    }

    private drawWaves({ context, width, height, inset, colors, mids, bass }: VisualizationFrame): void {
        context.globalAlpha = 0.16;

        for (let wave: number = 0; wave < 3; wave++) {
            context.fillStyle = colors[wave % colors.length];
            context.beginPath();
            context.moveTo(0, height);

            const base: number = (height - inset) * (0.9 - wave * 0.06);
            const amplitude: number = height * (0.015 + mids * 0.07 + bass * 0.04);

            for (let x: number = 0; x <= width + 12; x += 12) {
                context.lineTo(x, base - Math.sin((x / width) * (7 + wave * 2) + this.phase * (1 + wave * 0.4) + wave * 2) * amplitude);
            }

            context.lineTo(width, height);
            context.fill();
        }

        context.globalAlpha = 1;
    }

    // Mirrored around the vertical axis: bass at the top, highs at the bottom
    private drawRing({ context, bands, colors }: VisualizationFrame, x: number, y: number, radius: number): void {
        const bars: number = bands.length * 2;
        context.lineCap = 'round';
        context.lineWidth = Math.max(2, ((Math.PI * 2 * radius) / bars) * 0.5);

        for (let i: number = 0; i < bars; i++) {
            const band: number = i < bands.length ? i : bars - 1 - i;
            const angle: number = ((i + 0.5) / bars) * Math.PI * 2 - Math.PI / 2;
            const from: number = radius + 10;
            const to: number = from + 2 + Math.pow(bands[band], 1.6) * radius * 0.75;

            context.strokeStyle = colors[Math.floor((band / bands.length) * colors.length)];
            context.beginPath();
            context.moveTo(x + Math.cos(angle) * from, y + Math.sin(angle) * from);
            context.lineTo(x + Math.cos(angle) * to, y + Math.sin(angle) * to);
            context.stroke();
        }
    }

    private drawSparks(frame: VisualizationFrame, x: number, y: number, radius: number): void {
        const { context, colors, elapsed } = frame;

        if (!frame.isPaused && !frame.reduceMotion && this.sparks.length < 120 && Math.random() < frame.highs * elapsed * 90) {
            this.sparks.push({
                angle: Math.random() * Math.PI * 2,
                distance: radius * 1.3,
                life: 1,
                color: colors[Math.floor(Math.random() * colors.length)],
            });
        }

        for (const spark of this.sparks) {
            spark.distance += radius * 0.7 * elapsed;
            spark.life -= elapsed * 0.7;

            context.globalAlpha = Math.max(0, spark.life);
            context.fillStyle = spark.color;
            context.beginPath();
            context.arc(x + Math.cos(spark.angle) * spark.distance, y + Math.sin(spark.angle) * spark.distance, 2, 0, Math.PI * 2);
            context.fill();
        }

        this.sparks = this.sparks.filter((spark: Spark) => spark.life > 0);
        context.globalAlpha = 1;
    }
}
