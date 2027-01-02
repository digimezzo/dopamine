import { Component, ElementRef, HostListener, ViewChild, ViewEncapsulation } from '@angular/core';
import { SearchServiceBase } from '../../../services/search/search.service.base';
import { DocumentProxy } from '../../../common/io/document-proxy';
import { SettingsBase } from '../../../common/settings/settings.base';
import { KeyboardShortcut } from '../../../common/keyboard-shortcut';

@Component({
    selector: 'app-search-box',
    host: { style: 'display: block' },
    templateUrl: './search-box.component.html',
    encapsulation: ViewEncapsulation.None,
    standalone: false
})
export class SearchBoxComponent {
    @ViewChild('appSearchBox') public appSearchBoxRef?: ElementRef<HTMLInputElement>;

    public constructor(
        public searchService: SearchServiceBase,
        private documentProxy: DocumentProxy,
        private settings: SettingsBase,
    ) {}

    @HostListener('document:keydown', ['$event'])
    public handleKeyboardEvent(event: KeyboardEvent): void {
        const input = this.appSearchBoxRef?.nativeElement;
        if (!input) {
            return;
        }

        if (this.isSearchBoxFocused(input)) {
            this.handleSearchBoxKeys(event, input);
            return;
        }

        if (this.isSearchShortcut(event)) {
            this.focusSearchBox(event, input);
        }
    }

    public clearSearchText(): void {
        this.searchService.searchText = '';
    }

    private isSearchBoxFocused(input: HTMLInputElement): boolean {
        return input === this.documentProxy.getActiveElement();
    }

    private handleSearchBoxKeys(event: KeyboardEvent, input: HTMLInputElement): void {
        if (event.key === 'Escape') {
            this.clearSearchText();
        }

        if (event.key === 'Escape' || (event.key === 'Enter' && !event.isComposing)) {
            event.preventDefault();
            input.blur();
            return;
        }

        if (this.isSearchShortcut(event)) {
            event.preventDefault();
            input.select();
        }
    }

    private isSearchShortcut(event: KeyboardEvent): boolean {
        return KeyboardShortcut.matches(event, this.settings.searchShortcut);
    }

    private focusSearchBox(event: KeyboardEvent, input: HTMLInputElement): void {
        event.preventDefault();
        input.focus();
        input.select();
    }
}
