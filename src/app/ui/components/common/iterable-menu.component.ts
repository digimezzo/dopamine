import { Component, Input } from '@angular/core';

@Component({
    selector: 'app-iterable-menu',
    templateUrl: './iterable-menu.component.html',
    styleUrls: ['./iterable-menu.component.scss'],
    standalone: false,
})
export class IterableMenuComponent<T> {
    @Input() public highContrast: boolean = false;
    @Input() public tooltipKey!: string;
    @Input() public currentItem!: T;
    @Input() public items: T[] = [];
    @Input() public itemKeyFn!: (item: T) => string;
    @Input() public applyItemFn!: (item: T) => void;
    // When provided, this icon replaces the label where there is no room for text
    @Input() public iconClassFn?: (item: T) => string;
}
