import { VisualizationFrame } from './visualization';

/** Keeps the title of the song readable. The soft edge avoids a visible shape in the picture behind it. */
export function fadeBehindTitle({ context, width, contentBottom }: VisualizationFrame): void {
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
