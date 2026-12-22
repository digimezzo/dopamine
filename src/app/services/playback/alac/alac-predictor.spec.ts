import { reconstructSamples } from './alac-predictor';

// The orders 4 and 8 have unrolled loops. This straightforward version of the prediction checks them.
function reconstructSimply(residuals: Int32Array, coefficients: Int16Array, order: number, sampleBits: number): Int32Array {
    const extend = 32 - sampleBits;
    const output = new Int32Array(residuals.length);
    output[0] = residuals[0];

    for (let i = 1; i < residuals.length; i++) {
        if (i <= order) {
            output[i] = ((residuals[i] + output[i - 1]) << extend) >> extend;
            continue;
        }

        const top = output[i - order - 1];
        const differences = Array.from({ length: order }, (_, j) => (output[i - 1 - j] - top) | 0);
        const sum = differences.reduce((total, x, j) => (total + Math.imul(coefficients[j], x)) | 0, 1 << 8);
        let error = residuals[i];
        output[i] = ((error + top + (sum >> 9)) << extend) >> extend;
        const direction = Math.sign(error);

        for (let j = order - 1; j >= 0 && error * direction > 0; j--) {
            const sign = Math.sign(differences[j]) * direction;
            coefficients[j] += sign;
            error = (error - (order - j) * (Math.imul(sign, differences[j]) >> 9)) | 0;
        }
    }

    return output;
}

describe('reconstructSamples', () => {
    for (const order of [4, 5, 8]) {
        for (const sampleBits of [16, 24]) {
            it(`should reconstruct ${sampleBits} bit samples with order ${order}`, () => {
                // Arrange
                let seed = order * sampleBits;
                const random = (): number => (seed = (Math.imul(seed, 1103515245) + 12345) | 0) >> 20;
                const residuals = Int32Array.from({ length: 4096 }, random);
                const coefficients = Int16Array.from({ length: order }, random);
                const expectedCoefficients = coefficients.slice();
                const expected = reconstructSimply(residuals, expectedCoefficients, order, sampleBits);
                const output = new Int32Array(residuals.length);

                // Act
                reconstructSamples(residuals, output, residuals.length, coefficients, order, sampleBits, 9);

                // Assert
                expect(output).toEqual(expected);
                expect(coefficients).toEqual(expectedCoefficients);
            });
        }
    }
});
