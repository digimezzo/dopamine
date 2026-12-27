import { CdkVirtualScrollViewport } from '@angular/cdk/scrolling';
import { ElementRef, NgZone } from '@angular/core';
import { VirtualScrollResizeDirective } from './virtual-scroll-resize.directive';

describe('VirtualScrollResizeDirective', () => {
    let resize: () => void;
    const observe = jest.fn();
    const disconnect = jest.fn();
    const checkViewportSize = jest.fn();

    function createSut(): VirtualScrollResizeDirective {
        global.ResizeObserver = jest.fn().mockImplementation((callback: () => void) => {
            resize = callback;

            return { observe, disconnect };
        });

        return new VirtualScrollResizeDirective(
            { checkViewportSize } as unknown as CdkVirtualScrollViewport,
            { nativeElement: {} } as ElementRef<HTMLElement>,
            { run: (fn: () => void) => fn() } as NgZone,
        );
    }

    beforeEach(() => jest.clearAllMocks());

    it('should measure the viewport again when its size changes', () => {
        createSut();

        resize();

        expect(observe).toHaveBeenCalledTimes(1);
        expect(checkViewportSize).toHaveBeenCalledTimes(1);
    });

    it('should stop observing when destroyed', () => {
        createSut().ngOnDestroy();

        expect(disconnect).toHaveBeenCalledTimes(1);
    });
});
