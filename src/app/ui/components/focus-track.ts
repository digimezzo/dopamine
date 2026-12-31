import { CdkVirtualScrollViewport } from '@angular/cdk/scrolling';
import { filter, take } from 'rxjs';

export function focusTrack(viewport: CdkVirtualScrollViewport, index: number): void {
    const focusRow = (): void => {
        const offset = index - viewport.getRenderedRange().start;
        const rows = viewport.elementRef.nativeElement.querySelectorAll<HTMLElement>('[appKeyboardItem]');
        rows[offset]?.focus();
    };

    const range = viewport.getRenderedRange();
    if (range.start <= index && index < range.end) {
        focusRow();
    } else {
        viewport.renderedRangeStream.pipe(
            filter((value) => value.start <= index && index < value.end),
            take(1),
        ).subscribe(() => requestAnimationFrame(focusRow));
        viewport.scrollToIndex(index);
    }
}
