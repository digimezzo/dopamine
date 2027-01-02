import { VisualizationMath } from '../visualization-math';
import { BeatTracker } from './beat-tracker';
import { fadeBehindTitle } from './fade-behind-title';
import { Visualization, VisualizationFrame } from './visualization';

// In units, measured from the middle of the back edge of the table. Negative is up.
type Point = [number, number];

const eightBeats: number = 8;

interface Hand {
    angle: number;
    reach: number;
}

/**
 * A DJ dancing behind her decks, drawn with straight neon lines only.
 * Surfaces aren't filled, but they do hide the lines behind them.
 */
export class DjVisualization implements Visualization {
    public readonly id: string = 'dj';
    public readonly name: string = 'visualization-dj';

    private readonly beat: BeatTracker = new BeatTracker();
    // Both hands start resting on the decks
    private leftHand: Hand = { angle: 0.4, reach: 3.6 };
    private rightHand: Hand = { angle: 0.4, reach: 3.6 };
    // How far she is into the move in which a wave runs through her arms, from 0 to 1
    private glide: number = 0;
    // Recent positions of the head, which makes the ends of the hair follow later than the roots
    private trail: number[] = new Array<number>(24).fill(0);
    private usualBass: number = 0;
    // How lively the music is, which decides how big her movements are
    private energy: number = 0;
    private pulse: number = 0;
    // 0 while the music is soft, 1 when it is going strong
    private intensity: number = 0;
    // The loudest recent level, and how hard the recent beats were
    private loudest: number = 0.6;
    private punch: number = 0;
    // Polygons which spread from behind her on every beat, each one a number between 0 and 1
    private waves: number[] = [];
    private sinceWave: number = 0;

    private context: CanvasRenderingContext2D;
    private unit: number = 1;
    private centerX: number = 0;
    private tableY: number = 0;

    public draw(frame: VisualizationFrame): void {
        const { context, width, contentBottom, isPaused, reduceMotion } = frame;
        const isDancing: boolean = !isPaused && !reduceMotion;

        this.listen(frame, isDancing);

        this.context = context;
        this.unit = Math.max(10, Math.min((contentBottom - 56) / 9.4, width / 15));
        this.centerX = width / 2;
        this.tableY = contentBottom - 10 - 1.5 * this.unit;

        const position: number = this.beat.position;
        // 1 on the beat, 0 half way to the next one
        const onBeat: number = isDancing ? Math.pow(Math.abs(Math.cos(position * Math.PI)), 3) : 0;
        const full: number = isDancing ? (0.45 + this.energy) * this.intensity : 0;
        const calm: number = isDancing ? 1 - this.intensity : 0;
        // Bends her knees on every beat, and a bit more when it hits hard
        const dip: number = (onBeat * 0.8 + this.pulse * 0.4) * full;
        // From one side to the other every two beats
        const sway: number = Math.sin(position * Math.PI * 0.5) * full;
        // While the music is soft, her hips roll slowly and her torso follows a little later
        const hipRoll: number = Math.sin(position * Math.PI * 0.25) * calm;
        const chestRoll: number = Math.sin(position * Math.PI * 0.25 - 1.2) * calm;

        const hips: Point = [sway * 0.6 + hipRoll * 0.5, 0.3 + dip * 0.2];
        const chest: Point = [sway * 0.25 + chestRoll * 0.25, -3.5 + dip * 0.55];
        const tilt: number = sway * 0.2 + chestRoll * 0.07;
        const head: Point = [chest[0] + sway * 0.45 + chestRoll * 0.2, chest[1] - 2.35 + dip * 0.45];

        this.trail.pop();
        this.trail.unshift(head[0]);

        context.save();
        context.lineCap = 'round';
        context.lineJoin = 'round';

        this.drawBackdrop(frame, chest);
        this.drawHair(frame, head, tilt);
        this.drawTorso(frame, hips, chest, head, sway + chestRoll * 0.5);
        this.drawHead(frame, head, tilt);
        this.drawTable(frame);
        this.drawArms(frame, chest, sway + chestRoll * 0.5, dip, isDancing);

        context.restore();
        fadeBehindTitle(frame);
    }

    private listen(frame: VisualizationFrame, isDancing: boolean): void {
        const { bass, elapsed, isPaused } = frame;
        if (isDancing) {
            this.beat.update(bass, elapsed);
        }

        const level: number = isDancing ? Math.min(1, (bass + VisualizationMath.average(frame.bands, 14, 40)) * 1.2) : 0;
        this.energy += (level - this.energy) * (1 - Math.exp(-elapsed / 0.8));

        const hit: number = Math.min(1, Math.max(0, bass - this.usualBass) * 5);
        this.usualBass += (bass - this.usualBass) * (1 - Math.exp(-elapsed / 0.6));
        this.pulse = Math.max(hit, this.pulse * Math.exp(-elapsed / 0.2));

        this.followIntensity(frame, isDancing);

        if (isPaused) {
            return;
        }

        this.sinceWave += elapsed;

        if (hit > 0.3 && this.sinceWave > 0.3) {
            this.waves.push(0);
            this.sinceWave = 0;
        }

        this.waves = this.waves.map((age: number) => age + elapsed * 0.7).filter((age: number) => age < 1);
    }

    // Loud compared to the rest of what was heard, and with a clear beat
    private followIntensity({ bass, bands, elapsed }: VisualizationFrame, isDancing: boolean): void {
        const loudness: number = VisualizationMath.average(bands, 0, 40);
        const ramp = (value: number, from: number, to: number): number => Math.min(1, Math.max(0, (value - from) / (to - from)));

        this.loudest = Math.max(loudness, 0.6, this.loudest * Math.exp(-elapsed / 60));
        // usualBass has already moved towards this frame, which is small enough to ignore
        this.punch = Math.max(bass - this.usualBass, this.punch * Math.exp(-elapsed / 1.5));

        const target: number = isDancing ? ramp(loudness / this.loudest, 0.65, 0.9) * ramp(this.punch, 0.03, 0.12) : 0;
        // She picks up quicker than she calms down
        const time: number = target > this.intensity ? 0.8 : 2;
        this.intensity += (target - this.intensity) * (1 - Math.exp(-elapsed / time));
    }

    private toScreen([x, y]: Point): [number, number] {
        return [this.centerX + x * this.unit, this.tableY + y * this.unit];
    }

    private trace(points: Point[], isClosed: boolean): void {
        this.context.beginPath();
        points.forEach((point: Point, i: number) => {
            const [x, y] = this.toScreen(point);

            if (i === 0) {
                this.context.moveTo(x, y);
            } else {
                this.context.lineTo(x, y);
            }
        });

        if (isClosed) {
            this.context.closePath();
        }
    }

    // A wide faint stroke below a thin bright one looks like neon, and is much cheaper than a shadow
    private line(points: Point[], color: string, weight: number = 1, alpha: number = 1, isClosed: boolean = false): void {
        const context: CanvasRenderingContext2D = this.context;
        const lineWidth: number = Math.max(1, this.unit * 0.035) * weight;

        this.trace(points, isClosed);
        context.strokeStyle = color;
        context.globalAlpha = alpha * (0.1 + this.pulse * 0.16);
        context.lineWidth = lineWidth * 5;
        context.stroke();
        context.globalAlpha = alpha;
        context.lineWidth = lineWidth;
        context.stroke();
        context.globalAlpha = 1;
    }

    // An outline which hides what is behind it, without painting anything itself
    private solid(points: Point[], color: string, weight: number = 1, alpha: number = 1): void {
        this.erase(points);
        this.line(points, color, weight, alpha, true);
    }

    private erase(points: Point[]): void {
        this.trace(points, true);
        this.context.globalCompositeOperation = 'destination-out';
        this.context.fillStyle = '#000';
        this.context.fill();
        this.context.globalCompositeOperation = 'source-over';
    }

    private polygon(center: Point, radiusX: number, radiusY: number, sides: number, turn: number = 0): Point[] {
        return Array.from({ length: sides }, (_, i: number): Point => {
            const angle: number = (i / sides) * Math.PI * 2 + turn;

            return [center[0] + Math.cos(angle) * radiusX, center[1] + Math.sin(angle) * radiusY];
        });
    }

    private color(colors: string[], index: number): string {
        return colors[index % colors.length];
    }

    private drawBackdrop({ colors, bands }: VisualizationFrame, chest: Point): void {
        // Rays which grow with their own part of the sound, bass at the sides and highs on top
        for (let i: number = 0; i <= 40; i++) {
            const angle: number = Math.PI + (i / 40) * Math.PI;
            const level: number = bands[Math.round((1 - Math.abs(i - 20) / 20) * 50)];
            const from: number = 4.3;
            const to: number = from + 0.4 + level * level * 7;
            this.line(
                [
                    [Math.cos(angle) * from * 1.25, chest[1] + Math.sin(angle) * from],
                    [Math.cos(angle) * to * 1.25, chest[1] + Math.sin(angle) * to],
                ],
                this.color(colors, 1),
                0.7,
                0.12 + level * 0.5,
            );
        }

        for (const age of this.waves) {
            this.line(
                this.polygon([0, chest[1] - 0.8], 2.5 + age * 11, 2.5 + age * 8, 6),
                this.color(colors, 2),
                1.2,
                (1 - age) * 0.6,
                true,
            );
        }
    }

    // Long straight strands which fall from the crown of the head over her shoulders
    private drawHair({ colors, highs }: VisualizationFrame, head: Point, tilt: number): void {
        for (let side: number = -1; side <= 1; side += 2) {
            for (let strand: number = 0; strand < 7; strand++) {
                const spread: number = strand / 6;
                const points: Point[] = [[head[0] + tilt * 1.2, head[1] - 1.15]];

                for (let i: number = 0; i <= 4; i++) {
                    const along: number = i / 4;
                    // The ends follow later than the roots
                    const lag: number = (this.trail[i * 5] - head[0]) * along * (1.4 + spread);
                    const flare: number =
                        Math.sin(this.beat.position * Math.PI - i * 0.9 + strand * 0.4) * (highs + this.pulse * 0.4) * along;

                    points.push([
                        head[0] + side * (0.72 + spread * 0.4 + along * (0.15 + spread * 0.75)) + lag + flare * 0.5,
                        head[1] - 0.65 + along * (2.5 + spread * 0.5),
                    ]);
                }

                this.line(points, this.color(colors, strand % 3 === 0 ? 2 : 0), 0.75, 0.9 - spread * 0.5);
            }
        }
    }

    private drawTorso({ colors }: VisualizationFrame, hips: Point, chest: Point, head: Point, sway: number): void {
        const main: string = this.color(colors, 0);
        const drop: number = sway * 0.4; // the shoulders tip while she moves

        const neckLeft: Point = [chest[0] - 0.36, chest[1] - 1.0];
        const neckRight: Point = [chest[0] + 0.36, chest[1] - 1.0];
        const shoulderLeft: Point = [chest[0] - 1.75, chest[1] - 0.55 + drop];
        const shoulderRight: Point = [chest[0] + 1.75, chest[1] - 0.55 - drop];
        const ribLeft: Point = [chest[0] - 1.15, chest[1] + 0.9];
        const ribRight: Point = [chest[0] + 1.15, chest[1] + 0.9];
        const waistLeft: Point = [(chest[0] + hips[0]) / 2 - 0.82, chest[1] + 2.1];
        const waistRight: Point = [(chest[0] + hips[0]) / 2 + 0.82, chest[1] + 2.1];
        const hipLeft: Point = [hips[0] - 1.3, hips[1]];
        const hipRight: Point = [hips[0] + 1.3, hips[1]];
        const middle: number = (chest[0] + hips[0]) / 2;

        // The neckline of her top is where her neck ends, so no line of skin crosses it
        const neckline: Point[] = [
            neckRight,
            [chest[0] + 0.3, chest[1] - 0.6],
            [chest[0], chest[1] - 0.47],
            [chest[0] - 0.3, chest[1] - 0.6],
            neckLeft,
        ];
        // Her neck hides the hair behind it
        const jawLeft: Point = [head[0] - 0.34, head[1] + 0.45];
        const jawRight: Point = [head[0] + 0.34, head[1] + 0.45];
        this.erase([jawLeft, jawRight, ...neckline]);
        this.line([jawLeft, neckLeft], main);
        this.line([jawRight, neckRight], main);
        const body: Point[] = [
            neckLeft,
            shoulderLeft,
            ribLeft,
            waistLeft,
            hipLeft,
            hipRight,
            waistRight,
            ribRight,
            shoulderRight,
            neckRight,
        ];
        this.erase([...body, ...neckline.slice(1)]);
        this.line(body, main, 1.3);

        const clothes: string = this.color(colors, 2);

        // Crop top, with a scooped neckline and a band along the bottom
        const hemLeft: Point = [chest[0] - 1.03, chest[1] + 1.2];
        const hemRight: Point = [chest[0] + 1.03, chest[1] + 1.2];
        this.solid([...neckline, shoulderLeft, ribLeft, hemLeft, hemRight, ribRight, shoulderRight], clothes);
        this.line(
            [
                [hemLeft[0] - 0.02, hemLeft[1] - 0.2],
                [hemRight[0] + 0.02, hemRight[1] - 0.2],
            ],
            clothes,
            0.6,
            0.7,
        );

        // Bare midriff
        this.line(
            [
                [middle, chest[1] + 1.65],
                [middle, chest[1] + 1.8],
            ],
            main,
            0.6,
            0.7,
        );

        // Skirt, which flares out from a waistband and disappears behind the decks
        const beltLeft: Point = [middle - 0.86, chest[1] + 2.1];
        const beltRight: Point = [middle + 0.86, chest[1] + 2.1];
        const skirtLeft: Point = [hips[0] - 2, hips[1] + 0.4];
        const skirtRight: Point = [hips[0] + 2, hips[1] + 0.4];
        this.solid(
            [beltLeft, beltRight, [hips[0] + 1.45, hips[1] - 0.6], skirtRight, skirtLeft, [hips[0] - 1.45, hips[1] - 0.6]],
            clothes,
            1.3,
        );
        this.line(
            [
                [beltLeft[0] - 0.08, beltLeft[1] + 0.24],
                [beltRight[0] + 0.08, beltRight[1] + 0.24],
            ],
            clothes,
            0.7,
        );

        // Pleats
        for (const pleat of [-0.6, -0.2, 0.2, 0.6]) {
            this.line(
                [
                    [middle + pleat * 0.9, beltLeft[1] + 0.24],
                    [hips[0] + pleat * 2.2, skirtLeft[1]],
                ],
                clothes,
                0.5,
                0.55,
            );
        }
    }

    private drawHead({ colors }: VisualizationFrame, head: Point, tilt: number): void {
        const at = (x: number, y: number): Point => [
            head[0] + x * Math.cos(tilt) - y * Math.sin(tilt),
            head[1] + x * Math.sin(tilt) + y * Math.cos(tilt),
        ];
        const main: string = this.color(colors, 0);
        const accent: string = this.color(colors, 2);

        // Face
        this.solid(
            [
                at(-0.3, -0.95),
                at(0.3, -0.95),
                at(0.68, -0.5),
                at(0.72, 0.15),
                at(0.45, 0.68),
                at(0, 1),
                at(-0.45, 0.68),
                at(-0.72, 0.15),
                at(-0.68, -0.5),
            ],
            main,
            1.2,
        );
        this.line([at(-0.68, -0.4), at(-0.05, -0.92), at(0.68, -0.2)], main);

        // Closed eyes, nose and mouth
        for (const side of [-1, 1]) {
            this.line([at(side * 0.13, -0.05), at(side * 0.3, 0.02), at(side * 0.5, -0.07)], accent);
            this.line([at(side * 0.12, -0.25), at(side * 0.52, -0.3)], main, 0.6);
        }

        this.line([at(0.02, -0.05), at(0.08, 0.3), at(-0.02, 0.34)], main, 0.7);
        this.line([at(-0.22, 0.55), at(0, 0.6), at(0.22, 0.53)], accent);

        // Headphones
        this.line([at(-0.82, -0.1), at(-0.72, -0.85), at(-0.3, -1.25), at(0.3, -1.25), at(0.72, -0.85), at(0.82, -0.1)], accent, 2);

        for (const side of [-1, 1]) {
            const cup: Point = at(side * 0.86, 0.1);
            this.solid(this.polygon(cup, 0.24, 0.44, 6, Math.PI / 2 + tilt), accent, 1.4);
            this.line(this.polygon(cup, 0.1 + this.pulse * 0.07, 0.2 + this.pulse * 0.12, 6, Math.PI / 2 + tilt), accent, 0.8, 1, true);
        }
    }

    // The table is seen slightly from above: two jog wheels and a mixer, across the whole width of her reach
    private drawTable({ colors, bands, width }: VisualizationFrame): void {
        const edge: string = this.color(colors, 1);
        const detail: string = this.color(colors, 0);
        const accent: string = this.color(colors, 2);
        const half: number = Math.min(7, width / this.unit / 2 - 0.3);
        const scale: number = half / 7;

        this.solid(
            [
                [-half * 0.94, 0],
                [half * 0.94, 0],
                [half, 1.5],
                [-half, 1.5],
            ],
            edge,
            1.4,
        );
        // The front of the table stays empty, so that the title of the song can be read
        this.line(
            [
                [-half, 1.5],
                [-half, 4],
            ],
            edge,
            1,
            0.5,
        );
        this.line(
            [
                [half, 1.5],
                [half, 4],
            ],
            edge,
            1,
            0.5,
        );

        for (const side of [-1, 1]) {
            const wheel: Point = [side * 4.5 * scale, 0.72];
            const turn: number = this.beat.position * 0.9;

            this.line(this.polygon(wheel, 1.6 * scale, 0.6, 16), detail, 1.2, 1, true);
            this.line(this.polygon(wheel, (1.25 + this.pulse * 0.1) * scale, 0.47, 16), edge, 0.7, 0.8, true);
            this.line(this.polygon(wheel, 0.45 * scale, 0.17, 8), accent, 1, 1, true);

            // Marks which show that the platter turns
            for (let i: number = 0; i < 12; i++) {
                const angle: number = turn + (i / 12) * Math.PI * 2;
                this.line(
                    [
                        [wheel[0] + Math.cos(angle) * 0.75 * scale, wheel[1] + Math.sin(angle) * 0.28],
                        [wheel[0] + Math.cos(angle) * 1.15 * scale, wheel[1] + Math.sin(angle) * 0.43],
                    ],
                    detail,
                    0.7,
                    0.7,
                );
            }

            this.line(this.polygon([side * 6.4 * scale, 0.35], 0.16 * scale, 0.09, 6), accent, 0.8, 1, true);
            this.line(
                [
                    [side * 6.35 * scale, 0.65],
                    [side * 6.65 * scale, 1.25],
                ],
                edge,
                0.8,
            );
        }

        // Four channels, each with knobs and a fader which rides on its part of the sound
        for (let channel: number = 0; channel < 4; channel++) {
            const x: number = (channel - 1.5) * 0.9 * scale;

            for (let knob: number = 0; knob < 3; knob++) {
                const center: Point = [x * (1 + knob * 0.03), 0.18 + knob * 0.24];
                const angle: number = bands[channel * 14 + knob * 4] * 4 - 2.5;

                this.line(this.polygon(center, 0.14 * scale, 0.08, 6), edge, 0.7, 0.9, true);
                this.line([center, [center[0] + Math.cos(angle) * 0.14 * scale, center[1] + Math.sin(angle) * 0.08]], accent, 0.7);
            }

            this.line(
                [
                    [x * 1.1, 0.88],
                    [x * 1.14, 1.4],
                ],
                detail,
                0.7,
                0.7,
            );
            const level: number = 1.36 - bands[channel * 14 + 2] * 0.44;
            this.line(
                [
                    [x * 1.12 - 0.17 * scale, level],
                    [x * 1.12 + 0.17 * scale, level],
                ],
                accent,
                2,
            );
        }
    }

    private drawArms(frame: VisualizationFrame, chest: Point, sway: number, dip: number, isDancing: boolean): void {
        const position: number = this.beat.position;
        const wave: number = Math.sin(position * Math.PI);
        const slow: number = Math.cos(position * Math.PI * 0.5);
        const move: number = isDancing ? Math.floor(position / eightBeats) % 6 : 0;
        const waveMove: number = 1;

        // Her hands at work: on the left deck, on the right deck or on the mixer
        const leftDeck: Point = [-3.3 + wave * 0.3, -0.4];
        const rightDeck: Point = [3.3 + slow * 0.15, -0.4 - Math.max(0, wave) * 0.3];
        const mixer: Point = [1.4 + slow * 0.25, -0.5 + wave * 0.15];
        const moves: [Point, Point][] = [
            [leftDeck, rightDeck],
            // Arm wave: elbows low and hands held out flat, with a wave running from one arm to the other
            [
                [chest[0] - 4.4, chest[1] + 0.5],
                [chest[0] + 4.4, chest[1] + 0.5],
            ],
            // One hand in the air
            [leftDeck, [3.1 + slow * 0.3, -7 + dip * 1.1]],
            [leftDeck, mixer],
            // The other hand in the air
            [[-3.1 + slow * 0.3, -7 + dip * 1.1], rightDeck],
            // Both hands up
            [
                [-2.9 - dip * 0.6, -6.6 + dip * 0.9],
                [2.9 + dip * 0.6, -6.6 + dip * 0.9],
            ],
        ];
        // While the music is soft, her arms stay along her body and move only a little
        const drift: number = Math.sin(position * Math.PI * 0.25 - 2);
        const resting: Point[] = [
            [-2.7 + drift * 0.3, -0.35],
            [2.7 + drift * 0.3, -0.35],
        ];
        const [leftTarget, rightTarget] = moves[move].map(([x, y]: Point, i: number): Point => [
            resting[i][0] + (x - resting[i][0]) * this.intensity,
            resting[i][1] + (y - resting[i][1]) * this.intensity,
        ]);
        this.leftHand = this.swing(this.leftHand, this.reachFor(chest, sway, -1, leftTarget), frame.elapsed);
        this.rightHand = this.swing(this.rightHand, this.reachFor(chest, sway, 1, rightTarget), frame.elapsed);

        this.glide += ((move === waveMove ? this.intensity : 0) - this.glide) * (1 - Math.exp(-frame.elapsed / 0.25));

        const flick: number = isDancing ? wave * 0.35 * this.intensity : 0;
        this.context.save();
        this.keepOutOfTop(frame, chest, sway);
        this.drawArm(frame, chest, sway, this.leftHand, -1, flick);
        this.drawArm(frame, chest, sway, this.rightHand, 1, -flick);
        this.context.restore();

        // The arms cover the sides of her top where they join her body, so those lines are drawn again
        for (const side of [-1, 1]) {
            this.line(
                [
                    [chest[0] + side * 1.75, chest[1] - 0.55 - side * sway * 0.4],
                    [chest[0] + side * 1.15, chest[1] + 0.9],
                ],
                this.color(frame.colors, 2),
            );
        }
    }

    // Nothing drawn after this shows inside her top, so the lines of her arms end where they reach it
    private keepOutOfTop({ width, height }: VisualizationFrame, chest: Point, sway: number): void {
        const top: Point[] = [
            [chest[0] - 1.75, chest[1] - 0.55 + sway * 0.4],
            [chest[0] - 1.15, chest[1] + 0.9],
            [chest[0] - 1.03, chest[1] + 1.2],
            [chest[0] + 1.03, chest[1] + 1.2],
            [chest[0] + 1.15, chest[1] + 0.9],
            [chest[0] + 1.75, chest[1] - 0.55 - sway * 0.4],
        ];

        this.context.beginPath();
        this.context.rect(0, 0, width, height);
        top.forEach((point: Point, i: number) => {
            const [x, y] = this.toScreen(point);

            if (i === 0) {
                this.context.moveTo(x, y);
            } else {
                this.context.lineTo(x, y);
            }
        });
        this.context.closePath();
        this.context.clip('evenodd');
    }

    private shoulderOf(chest: Point, sway: number, side: number): Point {
        return [chest[0] + side * 1.5, chest[1] - 0.2 - side * sway * 0.35];
    }

    // Where a hand is, seen from its shoulder. The angle is 0 hanging down, and grows as the arm is raised sideways.
    private reachFor(chest: Point, sway: number, side: number, target: Point): Hand {
        const [x, y] = this.shoulderOf(chest, sway, side);
        let angle: number = Math.atan2(side * (target[0] - x), target[1] - y);

        // Straight up and a bit inwards is still "up", and not a full turn back
        if (angle < -Math.PI / 2) {
            angle += Math.PI * 2;
        }

        return { angle, reach: Math.hypot(target[0] - x, target[1] - y) };
    }

    // Moves a hand along an arc around its shoulder, never faster than an arm can swing
    private swing(hand: Hand, target: Hand, elapsed: number): Hand {
        const blend: number = 1 - Math.exp(-elapsed / 0.16);
        const step = (distance: number, fastest: number): number =>
            Math.max(-fastest * elapsed, Math.min(fastest * elapsed, distance * blend));

        return {
            angle: hand.angle + step(target.angle - hand.angle, 2.6),
            reach: hand.reach + step(target.reach - hand.reach, 3.5),
        };
    }

    private drawArm({ colors }: VisualizationFrame, chest: Point, sway: number, pose: Hand, side: number, flick: number): void {
        // The arm starts at the corner of her shoulder and at her armpit, so that it grows out of her body
        const corner: Point = [chest[0] + side * 1.75, chest[1] - 0.55 - side * sway * 0.4];
        const armpit: Point = [chest[0] + side * 1.36, chest[1] + 0.3 - side * sway * 0.25];
        const shoulder: Point = this.shoulderOf(chest, sway, side);
        const bone: number = 2.15;
        // An arm which is folded up completely looks broken
        const reach: number = Math.max(2.5, Math.min(pose.reach, bone * 2 - 0.01));
        const ux: number = side * Math.sin(pose.angle);
        const uy: number = Math.cos(pose.angle);
        let wrist: Point = [shoulder[0] + ux * reach, shoulder[1] + uy * reach];
        // When her hand is low, her elbow points backwards rather than sideways, so less of the bend can be seen
        const low: number = Math.min(1, Math.max(0, (wrist[1] - shoulder[1]) / 2.5));
        const bend: number = Math.sqrt(bone * bone - (reach / 2) * (reach / 2)) * (1 - low * 0.55);
        // Her elbow always leans outwards and a bit down. Taking the part of that direction which is across the arm
        // means that it can never jump from one side of the arm to the other.
        const length: number = Math.hypot(1, 0.35);
        const poleX: number = side / length;
        const poleY: number = 0.35 / length;
        const alongArm: number = poleX * ux + poleY * uy;
        const acrossX: number = poleX - alongArm * ux;
        const acrossY: number = poleY - alongArm * uy;
        const scale: number = bend / Math.max(0.6, Math.hypot(acrossX, acrossY));
        let elbow: Point = [(shoulder[0] + wrist[0]) / 2 + acrossX * scale, (shoulder[1] + wrist[1]) / 2 + acrossY * scale];

        // An elbow doesn't rise above its shoulder while the hand is below it
        if (wrist[1] > shoulder[1]) {
            elbow[1] = Math.max(elbow[1], shoulder[1]);
        }

        // The wave starts in her left arm and reaches the elbow, wrist and fingers of each arm one after the other
        const ripple = (place: number): number => Math.sin(this.beat.position * Math.PI - side * place * 0.8);

        if (this.glide > 0.001) {
            const mix = (from: Point, to: Point): Point => [
                from[0] + (to[0] - from[0]) * this.glide,
                from[1] + (to[1] - from[1]) * this.glide,
            ];
            // Angles are measured from horizontal, pointing away from her body. Positive is down.
            const along = (from: Point, angle: number): Point => [
                from[0] + side * Math.cos(angle) * bone,
                from[1] + Math.sin(angle) * bone,
            ];
            // The upper arm always points down and the forearm up, so that her elbow stays bent in a V
            const vElbow: Point = along(shoulder, 1 + ripple(1) * 0.18);
            elbow = mix(elbow, vElbow);
            wrist = mix(wrist, along(vElbow, -0.55 + ripple(2) * 0.3));
        }

        const upper: number = Math.atan2(elbow[1] - shoulder[1], elbow[0] - shoulder[0]);
        const fore: number = Math.atan2(wrist[1] - elbow[1], wrist[0] - elbow[0]);
        // The hand follows the direction of the forearm
        const level: number = (side > 0 ? 0 : Math.PI) + side * ripple(3) * 0.2; // nearly horizontal
        const resting: number = fore + flick * (1 - low);
        const direction: number = resting + Math.atan2(Math.sin(level - resting), Math.cos(level - resting)) * this.glide;

        const reachFrom = (point: Point, angle: number, distance: number): Point => [
            point[0] + Math.cos(angle) * distance,
            point[1] + Math.sin(angle) * distance,
        ];

        // A point on the hand: how far beyond the wrist, and how far to the side
        const onHand = (along: number, across: number): Point =>
            reachFrom(reachFrom(wrist, direction, along), direction + Math.PI / 2, across);

        // Halfway between the two parts, and far enough out that the arm doesn't get thinner when it bends
        const turn: number = Math.atan2(Math.sin(fore - upper), Math.cos(fore - upper));
        const crease: number = upper + turn / 2 + Math.PI / 2;
        const girth: number = 0.22 / Math.max(0.6, Math.cos(turn / 2));

        // +1 or -1, for the two sides of the arm
        const span: number = -Math.sin(upper) * (corner[0] - armpit[0]) + Math.cos(upper) * (corner[1] - armpit[1]);
        const outer: number = span >= 0 ? 1 : -1;
        // A raised arm lines up with her shoulder and armpit, which would pinch it. It then starts across itself instead.
        const pinched: number = Math.max(0, 1 - Math.abs(span) / 0.75);
        const start = (sign: number): Point => {
            const [x, y] = sign === outer ? corner : armpit;
            const [acrossStartX, acrossStartY] = reachFrom(reachFrom(shoulder, upper, 0.3), upper + (sign * Math.PI) / 2, 0.34);

            return [x + (acrossStartX - x) * pinched, y + (acrossStartY - y) * pinched];
        };
        const edge = (sign: number): Point[] => [
            start(sign),
            reachFrom(elbow, crease, sign * girth),
            reachFrom(wrist, fore + (sign * Math.PI) / 2, 0.13),
        ];

        // Her thumbs point inwards
        // During the arm wave, her palms face down, so they are underneath
        const thumb: number = this.glide > 0.5 ? side : Math.sin(direction) * side >= 0 ? 1 : -1;
        const hand: [number, number][] = [
            [0.2, 0.19],
            [0.46, 0.43],
            [0.57, 0.37],
            [0.43, 0.18],
            [0.94, 0.17],
            [1.05, 0.04],
            [1.01, -0.1],
            [0.9, -0.2],
            [0.42, -0.2],
        ];
        const outline: Point[] = hand.map(([along, across]) => onHand(along, across * thumb));

        if (thumb < 0) {
            outline.reverse();
        }

        // Arm and hand are one outline, so that there are no seams at the joints
        // It stays open at the shoulder, where no line should cross it
        // The lower line starts well inside her top, where it doesn't show, so that it always reaches the edge of it
        const reaching = (sign: number): Point[] => {
            const points: Point[] = edge(sign);

            if (sign !== outer) {
                const [[x, y], [nextX, nextY]] = points;
                const back: number = 0.6 / Math.max(0.001, Math.hypot(nextX - x, nextY - y));
                points.unshift([x - (nextX - x) * back, y - (nextY - y) * back]);
            }

            return points;
        };
        const arm: Point[] = [...reaching(1), ...outline, ...reaching(-1).reverse()];
        this.erase(arm);
        this.line(arm, this.color(colors, 0), 1.2);

        // Three lines divide the hand into four fingers
        for (const across of [0.08, -0.01, -0.1]) {
            this.line([onHand(0.52, across * thumb), onHand(0.9, across * thumb)], this.color(colors, 0), 0.6, 0.7);
        }
    }
}
