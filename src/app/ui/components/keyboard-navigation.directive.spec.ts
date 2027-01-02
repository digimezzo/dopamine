import { CdkVirtualScrollViewport } from '@angular/cdk/scrolling';
import { Subject } from 'rxjs';
import { focusTrack } from './focus-track';
import { ElementRef } from '@angular/core';
import { KeyboardNavigationDirective } from './keyboard-navigation.directive';

it('selects a keyboard item with Space and activates it with Enter', () => {
    const row = document.createElement('div');
    row.setAttribute('appKeyboardItem', '');
    const directive = new KeyboardNavigationDirective(new ElementRef(row));
    directive.ngAfterViewInit();
    expect(row.tabIndex).toBe(0);

    const events: string[] = [];
    for (const type of ['mousedown', 'dblclick']) {
        row.addEventListener(type, () => events.push(type));
    }
    row.addEventListener('keydown', (event) => directive.navigate(event));
    row.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    expect(events).toEqual(['mousedown']);
    row.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(events).toEqual(['mousedown', 'mousedown', 'dblclick']);
});

it('moves between rows and respects list boundaries', () => {
    const list = document.createElement('div');
    const rows = Array.from({ length: 3 }, () => {
        const row = document.createElement('div');
        row.setAttribute('appKeyboardItem', '');
        list.append(row);
        const directive = new KeyboardNavigationDirective(new ElementRef(row));
        directive.ngAfterViewInit();
        row.addEventListener('keydown', (event) => directive.navigate(event));
        return row;
    });
    document.body.append(list);
    try {
        rows[0].focus();
        for (const [key, index] of [['ArrowDown', 1], ['End', 2], ['ArrowDown', 2], ['Home', 0]] as const) {
            document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key }));
            expect(document.activeElement).toBe(rows[index]);
        }
    } finally {
        list.remove();
    }
});

it('waits for the playing track to be rendered before focusing the correct virtual row', () => {
    const container = document.createElement('div');
    container.innerHTML = '<button appKeyboardItem>First</button><button appKeyboardItem>Playing</button>';
    document.body.append(container);
    const renderedRangeStream = new Subject<{ start: number; end: number }>();
    let range = { start: 0, end: 2 };
    const viewport = {
        elementRef: new ElementRef(container),
        getRenderedRange: () => range,
        scrollToIndex: jest.fn(),
        renderedRangeStream,
    };
    const frame = jest.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
        callback(0);
        return 1;
    });
    try {
        focusTrack(viewport as unknown as CdkVirtualScrollViewport, 51);
        expect(viewport.scrollToIndex).toHaveBeenCalledWith(51);
        range = { start: 50, end: 52 };
        renderedRangeStream.next(range);
        expect(document.activeElement).toBe(container.lastElementChild);
    } finally {
        frame.mockRestore();
        container.remove();
    }
});
