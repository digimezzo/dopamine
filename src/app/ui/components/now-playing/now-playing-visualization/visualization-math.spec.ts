import { VisualizationMath } from './visualization-math';

describe('VisualizationMath', () => {
    describe('toLogBands', () => {
        it('should return silence for silent input', () => {
            const bands: Float32Array = new Float32Array(60);

            VisualizationMath.toLogBands(new Uint8Array(1024), 44100, bands);

            expect(Math.max(...bands)).toEqual(0);
        });

        it('should put a low tone in the lower bands only', () => {
            const data: Uint8Array = new Uint8Array(1024);
            data[5] = 255; // about 108 Hz
            const bands: Float32Array = new Float32Array(60);

            VisualizationMath.toLogBands(data, 44100, bands);

            expect(VisualizationMath.average(bands, 0, 20)).toBeGreaterThan(0);
            expect(VisualizationMath.average(bands, 20, 60)).toEqual(0);
        });
    });

    describe('smooth', () => {
        it('should rise faster than it falls', () => {
            const rise: number = VisualizationMath.smooth(0, 1, 0.016);
            const fall: number = 1 - VisualizationMath.smooth(1, 0, 0.016);

            expect(rise).toBeGreaterThan(fall);
        });
    });
});
