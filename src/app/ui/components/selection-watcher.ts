import { Injectable, OnDestroy } from '@angular/core';
import { ISelectable } from '../interfaces/i-selectable';

@Injectable()
export class SelectionWatcher<T extends ISelectable = ISelectable> implements OnDestroy {
    private static activeWatcher: SelectionWatcher<ISelectable> | undefined;
    private static liveWatchers: SelectionWatcher<ISelectable>[] = [];
    private static isKeyListenerRegistered: boolean = false;

    // Called after CTRL/CMD+A selected all items, so that owners can persist the selection
    public onSelectAll: (() => void) | undefined;

    private items: T[] = [];
    private lastSelectedItem: T;

    public constructor() {
        SelectionWatcher.liveWatchers.push(this as unknown as SelectionWatcher<ISelectable>);

        if (!SelectionWatcher.isKeyListenerRegistered && typeof document !== 'undefined') {
            SelectionWatcher.isKeyListenerRegistered = true;
            document.addEventListener('keydown', (event: KeyboardEvent) => SelectionWatcher.handleKeyDown(event));
        }
    }

    // True when this list is the one the user clicked in last
    public get isActive(): boolean {
        return (SelectionWatcher.activeWatcher as unknown) === this;
    }

    public get selectedItems(): T[] {
        return this.items.filter((x) => x.isSelected);
    }

    public ngOnDestroy(): void {
        SelectionWatcher.liveWatchers = SelectionWatcher.liveWatchers.filter((x) => (x as unknown) !== this);

        if ((SelectionWatcher.activeWatcher as unknown) === this) {
            SelectionWatcher.activeWatcher = undefined;
        }
    }

    public selectAll(): void {
        this.items.forEach((x) => (x.isSelected = true));

        if (this.items.length > 0) {
            this.lastSelectedItem = this.items[this.items.length - 1];
        }

        if (this.onSelectAll != undefined) {
            this.onSelectAll();
        }
    }

    private static handleKeyDown(event: KeyboardEvent): void {
        const isSelectAll: boolean =
            (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'a';

        // Fall back to the most recently created watcher when the user has not clicked in a list yet
        const watcher: SelectionWatcher | undefined =
            SelectionWatcher.activeWatcher ?? SelectionWatcher.liveWatchers[SelectionWatcher.liveWatchers.length - 1];

        if (!isSelectAll || watcher == undefined) {
            return;
        }

        const target: HTMLElement | null = event.target as HTMLElement | null;

        if (target != undefined && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) {
            return;
        }

        event.preventDefault();
        watcher.selectAll();
    }

    public initialize(items: T[] | undefined, selectFirstItem: boolean = false): void {
        if (items == undefined) {
            return;
        }

        this.items = items;
        this.lastSelectedItem = undefined as unknown as T;

        if (this.items.length > 0) {
            this.items.forEach((x) => (x.isSelected = false));

            if (selectFirstItem) {
                this.items[0].isSelected = true;
            }
        }
    }

    // Sets the items in the order in which they are displayed, preserving the current selection
    public setDisplayedItems(items: T[]): void {
        this.items = items;
    }

    public setSelectedItems(event: MouseEvent | undefined, item: T | undefined): void {
        if (event == undefined) {
            return;
        }

        if (item == undefined) {
            return;
        }

        SelectionWatcher.activeWatcher = this as unknown as SelectionWatcher<ISelectable>;

        // Opening the context menu must never deselect the item. On macOS, CTRL+click also opens the context menu.
        const opensContextMenu: boolean = event.button === 2 || (event.ctrlKey && navigator.platform.startsWith('Mac'));

        if (opensContextMenu) {
            if (!item.isSelected) {
                this.selectSingleItem(item);
            }
        } else if (event.ctrlKey) {
            // CTRL is pressed: add item to, or remove item from selection
            this.toggleItemSelection(item);
        } else if (event.shiftKey) {
            // SHIFT is pressed: select a range of items
            this.selectItemsRange(item);
        } else {
            if (event.button !== 0 && this.selectedItems.length > 1) {
                return;
            }

            this.selectSingleItem(item);
        }
    }

    private toggleItemSelection(item: T): void {
        item.isSelected = !item.isSelected;

        if (item.isSelected) {
            this.lastSelectedItem = item;
        }
    }

    private selectItemsRange(item: T): void {
        const currentItemIndex: number = this.items.indexOf(item);
        let lastSelectedItemIndex: number = this.items.indexOf(item);

        if (this.lastSelectedItem != undefined && this.items.indexOf(this.lastSelectedItem) >= 0) {
            lastSelectedItemIndex = this.items.indexOf(this.lastSelectedItem);
        } else {
            this.lastSelectedItem = item;
        }

        let lowIndex: number = currentItemIndex;
        let highIndex: number = lastSelectedItemIndex;

        if (currentItemIndex > lastSelectedItemIndex) {
            lowIndex = lastSelectedItemIndex;
            highIndex = currentItemIndex;
        }

        for (let i = 0; i < this.items.length; i++) {
            // The anchor (last clicked without SHIFT) stays fixed; the range replaces the previous selection
            this.items[i].isSelected = lowIndex <= i && i <= highIndex;
        }
    }

    private selectSingleItem(item: T): void {
        const currentItemIndex: number = this.items.indexOf(item);

        for (let i = 0; i < this.items.length; i++) {
            this.items[i].isSelected = false;

            if (i === currentItemIndex) {
                this.items[i].isSelected = true;
                this.lastSelectedItem = item;
            }
        }
    }
}
