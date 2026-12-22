import { Directive, ElementRef, Input, OnDestroy, signal } from '@angular/core';

export type PaneKind = 'list' | 'content' | 'tracks';

/**
 * Limits the widths of the panes of a horizontal as-split (percent unit).
 * Each split must have exactly one 'content' pane, which takes up the remaining space.
 */
@Directive({
    selector: '[appPaneWidthLimits]',
    exportAs: 'appPaneWidthLimits',
    standalone: false,
})
export class PaneWidthLimitsDirective implements OnDestroy {
    private static readonly minimumPaneWidthPixels: number = 220;
    private static readonly maximumListWidthPixels: number = 400;
    private static readonly maximumTracksPercent: number = 50;
    private static readonly fallbackMinimumPercent: number = 5;
    private static readonly fallbackMaximumPercent: number = 95;
    private static readonly gutterWidthPixels: number = 4;

    private readonly width = signal(0);
    private readonly resizeObserver: ResizeObserver;

    @Input('appPaneWidthLimits') public paneKinds: PaneKind[] = [];

    public constructor(elementRef: ElementRef<HTMLElement>) {
        this.resizeObserver = new ResizeObserver((entries) => this.width.set(entries[0].contentRect.width));
        this.resizeObserver.observe(elementRef.nativeElement);
    }

    public ngOnDestroy(): void {
        this.resizeObserver.disconnect();
    }

    public minSize(): number {
        if (this.availableWidth() <= 0) {
            return PaneWidthLimitsDirective.fallbackMinimumPercent;
        }

        const minimumPercent: number = this.toPercent(PaneWidthLimitsDirective.minimumPaneWidthPixels);

        return Math.min(Math.max(minimumPercent, PaneWidthLimitsDirective.fallbackMinimumPercent), 100 / this.paneKinds.length);
    }

    public maxSize(paneIndex: number): number {
        const kind: PaneKind = this.paneKinds[paneIndex];

        if (this.availableWidth() <= 0 || kind === 'content') {
            return PaneWidthLimitsDirective.fallbackMaximumPercent;
        }

        if (kind === 'tracks') {
            return PaneWidthLimitsDirective.maximumTracksPercent;
        }

        const maximumPercent: number = this.toPercent(PaneWidthLimitsDirective.maximumListWidthPixels);

        return Math.min(Math.max(maximumPercent, this.minSize()), PaneWidthLimitsDirective.fallbackMaximumPercent);
    }

    public sizes(...requestedSizes: number[]): number[] {
        const contentIndex: number = this.paneKinds.indexOf('content');

        if (this.availableWidth() <= 0 || contentIndex < 0) {
            return requestedSizes;
        }

        const minimum: number = this.minSize();

        if (requestedSizes.every((size, i) => size >= minimum && size <= this.maxSize(i))) {
            return requestedSizes;
        }

        // Clamp the side panes. The content pane gets whatever is left.
        const sizes: number[] = requestedSizes.map((size, i) =>
            i === contentIndex ? 0 : Math.min(Math.max(size, minimum), this.maxSize(i)),
        );
        const sideTotal: number = sizes.reduce((sum, size) => sum + size, 0);
        const maximumSideTotal: number = 100 - minimum;

        // If the content pane would become too narrow, shrink the side panes towards their minimum.
        if (sideTotal > maximumSideTotal) {
            const sideMinimumTotal: number = minimum * (sizes.length - 1);
            const factor: number = (maximumSideTotal - sideMinimumTotal) / (sideTotal - sideMinimumTotal);

            sizes.forEach((size, i) => {
                if (i !== contentIndex) {
                    sizes[i] = minimum + (size - minimum) * factor;
                }
            });
        }

        sizes[contentIndex] = Math.max(100 - Math.min(sideTotal, maximumSideTotal), minimum);

        return sizes;
    }

    private availableWidth(): number {
        return this.width() - (this.paneKinds.length - 1) * PaneWidthLimitsDirective.gutterWidthPixels;
    }

    private toPercent(pixels: number): number {
        return (pixels / this.availableWidth()) * 100;
    }
}
