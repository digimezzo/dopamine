export class VisualizationMath {
    /**
     * Groups linear FFT bins into logarithmically spaced bands, so that bass doesn't get squeezed into a few pixels.
     * Writes values between 0 and 1 into bands.
     */
    public static toLogBands(data: Uint8Array, sampleRate: number, bands: Float32Array): void {
        const minFrequency: number = 40;
        const maxFrequency: number = Math.min(16000, sampleRate / 2);
        const hertzPerBin: number = sampleRate / 2 / data.length;

        for (let band: number = 0; band < bands.length; band++) {
            const from: number = minFrequency * Math.pow(maxFrequency / minFrequency, band / bands.length);
            const to: number = minFrequency * Math.pow(maxFrequency / minFrequency, (band + 1) / bands.length);
            const firstBin: number = Math.min(data.length - 1, Math.floor(from / hertzPerBin));
            const lastBin: number = Math.min(data.length, Math.max(firstBin + 1, Math.ceil(to / hertzPerBin)));

            let peak: number = 0;

            for (let bin: number = firstBin; bin < lastBin; bin++) {
                peak = Math.max(peak, data[bin]);
            }

            bands[band] = peak / 255;
        }
    }

    /** Rises quickly and falls slowly, independently of the frame rate. */
    public static smooth(current: number, target: number, elapsedSeconds: number): number {
        const timeConstant: number = target > current ? 0.008 : 0.14;

        return current + (target - current) * (1 - Math.exp(-elapsedSeconds / timeConstant));
    }

    public static average(values: Float32Array, from: number, to: number): number {
        let sum: number = 0;

        for (let i: number = from; i < to; i++) {
            sum += values[i];
        }

        return to > from ? sum / (to - from) : 0;
    }
}
