import { CdkVirtualScrollViewport } from '@angular/cdk/scrolling';
import { Directive, ElementRef, NgZone, OnDestroy } from '@angular/core';

/**
 * A virtual scroll viewport only measures itself when it is created and when the window is resized. This makes
 * every viewport measure itself again when its own size changes, for example when it was hidden behind the
 * pinned queue. Without this, it only renders the few items which fit in the old size.
 */
@Directive({
    selector: 'cdk-virtual-scroll-viewport',
    standalone: false,
})
export class VirtualScrollResizeDirective implements OnDestroy {
    private readonly resizeObserver: ResizeObserver;

    public constructor(viewport: CdkVirtualScrollViewport, elementRef: ElementRef<HTMLElement>, ngZone: NgZone) {
        // ResizeObserver callbacks don't trigger change detection by themselves
        this.resizeObserver = new ResizeObserver(() => ngZone.run(() => viewport.checkViewportSize()));
        this.resizeObserver.observe(elementRef.nativeElement);
    }

    public ngOnDestroy(): void {
        this.resizeObserver.disconnect();
    }
}
