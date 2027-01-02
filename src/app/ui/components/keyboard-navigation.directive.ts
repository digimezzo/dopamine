import { CdkVirtualScrollViewport } from '@angular/cdk/scrolling';
import { filter, take } from 'rxjs';
import { Directive, ElementRef, HostListener, Optional } from '@angular/core';

@Directive({
    selector: 'div[matMenuTriggerFor][tabindex], div[click], i[click], span[click], td[click], a[click]:not([href]), app-text-icon-secondary-button[click], app-icon-button[click], app-big-icon-button[click], app-icon-text-button[click], app-transparent-button[click], app-accent-button[click], app-sub-menu-item, [appKeyboardItem]',
    standalone: false,
})
export class KeyboardNavigationDirective {
    public constructor(private element: ElementRef<HTMLElement>, @Optional() private viewport: CdkVirtualScrollViewport | null = null) {}

    public ngAfterViewInit(): void {
        const host = this.element.nativeElement;
        if (!host.hasAttribute('appKeyboardItem') && (host.matches('[tabindex], [role], .pointer-events-none') || host.querySelector('button, input, a[href]'))) {
            return;
        }

        host.tabIndex = 0;
        host.setAttribute('role', 'button');
    }

    @HostListener('keydown', ['$event'])
    public navigate(event: KeyboardEvent): void {
        const host = this.element.nativeElement;
        if (event.target !== host || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
            host.getAttribute('role') !== 'button' || host.matches('[disabled], [aria-disabled="true"]')) {
            return;
        }

        if (event.key === 'ContextMenu' && host.hasAttribute('appKeyboardItem')) {
            event.preventDefault();
            this.openContextMenu(host);
            return;
        }

        if (host.hasAttribute('appKeyboardItem') && ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'Home', 'End'].includes(event.key)) {
            event.preventDefault();
            this.moveItem(host, event.key);
            return;
        }

        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            if (!event.repeat) {
                if (host.hasAttribute('appKeyboardItem')) {
                    host.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
                }
                if (event.key === 'Enter' || !host.hasAttribute('appKeyboardItem')) {
                    host.click();
                }
                if (event.key === 'Enter' && host.hasAttribute('appKeyboardItem')) {
                    const item = host.firstElementChild ?? host;
                    item.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
                }
            }
            return;
        }

        if (event.key === 'Home' || event.key === 'End') {
            const controls = host.parentElement?.querySelectorAll<HTMLElement>(':scope > [tabindex="0"]');
            if (controls?.length) {
                event.preventDefault();
                controls[event.key === 'Home' ? 0 : controls.length - 1].focus();
            }
            return;
        }

        const direction = ['ArrowDown', 'ArrowRight'].includes(event.key) ? 1 :
            ['ArrowUp', 'ArrowLeft'].includes(event.key) ? -1 : 0;
        if (direction === 0 || !host.parentElement) {
            return;
        }

        const siblings = Array.from(host.parentElement.children).filter(
            (item): item is HTMLElement => item instanceof HTMLElement && item.tabIndex === 0 && item.getClientRects().length > 0,
        );
        const next = siblings[siblings.indexOf(host) + direction];
        if (next) {
            event.preventDefault();
            next.focus();
        }
    }

    @HostListener('keydown.shift.f10', ['$event'])
    public showMenu(event: Event): void {
        const host = this.element.nativeElement;
        if (event.target === host && host.hasAttribute('appKeyboardItem')) {
            event.preventDefault();
            this.openContextMenu(host);
        }
    }

    private openContextMenu(host: HTMLElement): void {
        const bounds = host.getBoundingClientRect();
        const item = host.firstElementChild ?? host;
        item.dispatchEvent(new MouseEvent('contextmenu', {
            bubbles: true,
            cancelable: true,
            button: 2,
            clientX: bounds.left + bounds.width / 2,
            clientY: bounds.top + bounds.height / 2,
        }));
    }

    private moveItem(host: HTMLElement, key: string): void {
        const container = host.closest('.cdk-virtual-scroll-content-wrapper') ?? host.parentElement;
        if (!container) {
            return;
        }

        const items = (): HTMLElement[] => Array.from(container.querySelectorAll<HTMLElement>('[appKeyboardItem]'));
        const rendered = items();
        const viewport = this.viewport;
        const range = viewport?.getRenderedRange() ?? { start: 0, end: rendered.length };
        const columns = Math.max(1, Math.ceil(rendered.length / (range.end - range.start || 1)));
        const index = range.start * columns + rendered.indexOf(host);
        const last = (viewport?.getDataLength() ?? rendered.length) * columns - 1;
        const offsets: Record<string, number> = {
            ArrowDown: columns,
            ArrowUp: -columns,
            ArrowLeft: -1,
            ArrowRight: 1,
            Home: -index,
            End: last - index,
        };
        const target = index + offsets[key];
        if (target < 0 || target > last) {
            return;
        }

        const focusItem = (): void => {
            const start = viewport?.getRenderedRange().start ?? 0;
            const rows = items();
            rows[Math.min(target - start * columns, rows.length - 1)]?.focus();
        };

        const row = Math.floor(target / columns);
        if (viewport && (row < range.start || row >= range.end)) {
            viewport.renderedRangeStream.pipe(filter((value) => value.start <= row && row < value.end), take(1))
                .subscribe(() => requestAnimationFrame(focusItem));
            viewport.scrollToIndex(row);
        } else {
            focusItem();
        }
    }
}
