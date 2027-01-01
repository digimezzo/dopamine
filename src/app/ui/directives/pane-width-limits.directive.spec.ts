import { ElementRef } from '@angular/core';
import { PaneKind, PaneWidthLimitsDirective } from './pane-width-limits.directive';

describe('PaneWidthLimitsDirective', () => {
    function createSut(width: number, kinds: PaneKind[]): PaneWidthLimitsDirective {
        global.ResizeObserver = class {
            public constructor(private callback: ResizeObserverCallback) {}
            public observe(): void {
                this.callback([{ contentRect: { width } } as ResizeObserverEntry], this as unknown as ResizeObserver);
            }
            public unobserve(): void {}
            public disconnect(): void {}
        };

        const sut = new PaneWidthLimitsDirective(new ElementRef(document.createElement('div')));
        sut.paneKinds = kinds;

        return sut;
    }

    const kinds: PaneKind[] = ['list', 'content', 'tracks'];

    it('should convert the pixel limits into percentages', () => {
        const sut = createSut(2008, kinds);

        expect(sut.minSize()).toBeCloseTo(11);
        expect(sut.maxSize(0)).toBeCloseTo(20);
        expect(sut.maxSize(2)).toEqual(50);
    });

    it('should not change sizes within the limits', () => {
        expect(createSut(1008, kinds).sizes(25, 50, 25)).toEqual([25, 50, 25]);
    });

    it('should give the space of capped panes to the content pane', () => {
        const sizes: number[] = createSut(2008, kinds).sizes(30, 10, 60);

        expect(sizes[0]).toBeCloseTo(20);
        expect(sizes[1]).toBeCloseTo(30);
        expect(sizes[2]).toBeCloseTo(50);
    });

    it('should respect all limits for any saved layout', () => {
        for (const width of [700, 1000, 1920, 3840]) {
            const sut = createSut(width, kinds);

            for (let left = 5; left <= 90; left += 5) {
                for (let right = 5; left + right <= 95; right += 5) {
                    const sizes: number[] = sut.sizes(left, 100 - left - right, right);

                    expect(sizes.reduce((a, b) => a + b, 0)).toBeCloseTo(100);
                    sizes.forEach((size, i) => {
                        expect(size).toBeGreaterThanOrEqual(sut.minSize() - 1e-9);
                        expect(size).toBeLessThanOrEqual(sut.maxSize(i));
                    });
                }
            }
        }
    });

    it('should only lower the minimum of the list pane', () => {
        const sut = createSut(1008, kinds);
        sut.listMinimumWidthPixels = 170;

        expect(sut.minSize(0)).toBeCloseTo(17);
        expect(sut.minSize(1)).toBeCloseTo(22);
        expect(sut.minSize(2)).toBeCloseTo(22);
        expect(sut.sizes(5, 70, 25)[0]).toBeCloseTo(17);
    });
});
