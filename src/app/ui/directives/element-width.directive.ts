import { Directive, ElementRef, EventEmitter, NgZone, OnDestroy, Output } from '@angular/core';

/**
 * Reports the width of an element whenever it changes. Unlike 'window:resize', this also
 * notices changes in the layout, such as the queue being pinned next to the element.
 */
@Directive({
    selector: '[appElementWidth]',
    standalone: false,
})
export class ElementWidthDirective implements OnDestroy {
    private readonly resizeObserver: ResizeObserver;

    @Output('appElementWidth') public widthChanged: EventEmitter<number> = new EventEmitter<number>();

    public constructor(elementRef: ElementRef<HTMLElement>, ngZone: NgZone) {
        // ResizeObserver callbacks don't trigger change detection by themselves
        this.resizeObserver = new ResizeObserver((entries) => ngZone.run(() => this.widthChanged.emit(entries[0].contentRect.width)));
        this.resizeObserver.observe(elementRef.nativeElement);
    }

    public ngOnDestroy(): void {
        this.resizeObserver.disconnect();
    }
}
