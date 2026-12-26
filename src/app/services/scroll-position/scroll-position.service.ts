import { Injectable } from '@angular/core';
import { SearchServiceBase } from '../search/search.service.base';
import { StringUtils } from '../../common/utils/string-utils';
import { SettingsBase } from '../../common/settings/settings.base';
import { Logger } from '../../common/logger';

@Injectable({ providedIn: 'root' })
export class ScrollPositionService {
    private static readonly saveDelayInMilliseconds: number = 500;
    private saveTimeout: ReturnType<typeof setTimeout> | undefined;
    private scrollPositions: Map<string, number> = new Map<string, number>();

    public constructor(
        private searchService: SearchServiceBase,
        private settings: SettingsBase,
        private logger: Logger,
    ) {
        this.load();

        // Saves a pending change, or a changed setting, when the application closes
        window.addEventListener('beforeunload', () => this.save());
    }

    public getScrollPosition(key: string): number {
        if (!this.settings.rememberScrollPosition || !StringUtils.isNullOrWhiteSpace(this.searchService.delayedSearchText)) {
            return 0;
        }

        return this.scrollPositions.get(key) ?? 0;
    }

    public setScrollPosition(key: string, scrollPosition: number): void {
        if (!this.settings.rememberScrollPosition || !StringUtils.isNullOrWhiteSpace(this.searchService.delayedSearchText)) {
            return;
        }

        this.scrollPositions.set(key, scrollPosition);
        this.scheduleSave();
    }

    private get mustPersist(): boolean {
        return this.settings.rememberScrollPosition && this.settings.rememberScrollPositionAfterRestart;
    }

    private load(): void {
        if (!this.mustPersist || StringUtils.isNullOrWhiteSpace(this.settings.scrollPositions)) {
            return;
        }

        try {
            this.scrollPositions = new Map<string, number>(Object.entries(JSON.parse(this.settings.scrollPositions) as object));
        } catch (e: unknown) {
            this.logger.error(e, 'Could not load scroll positions', 'ScrollPositionService', 'load');
        }
    }

    // Scroll events fire continuously, so we only write once scrolling pauses
    private scheduleSave(): void {
        if (!this.mustPersist) {
            return;
        }

        clearTimeout(this.saveTimeout);
        this.saveTimeout = setTimeout(() => this.save(), ScrollPositionService.saveDelayInMilliseconds);
    }

    private save(): void {
        clearTimeout(this.saveTimeout);
        this.settings.scrollPositions = this.mustPersist ? JSON.stringify(Object.fromEntries(this.scrollPositions)) : '';
    }
}
