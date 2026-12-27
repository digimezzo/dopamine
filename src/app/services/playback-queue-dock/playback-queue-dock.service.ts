import { Injectable } from '@angular/core';
import { SettingsBase } from '../../common/settings/settings.base';

/**
 * State of the playback queue when it is pinned next to the collection, instead of shown in the drawer.
 */
@Injectable({ providedIn: 'root' })
export class PlaybackQueueDockService {
    private _isQueueShown: boolean = true;

    public constructor(private settings: SettingsBase) {}

    public get isPinned(): boolean {
        return this.settings.pinPlaybackQueue;
    }

    public get isQueueShown(): boolean {
        return this.isPinned && this._isQueueShown;
    }

    public pin(): void {
        this.settings.pinPlaybackQueue = true;
        this._isQueueShown = true;
    }

    public unpin(): void {
        this.settings.pinPlaybackQueue = false;
    }

    public showQueue(): void {
        this._isQueueShown = true;
    }

    public hideQueue(): void {
        this._isQueueShown = false;
    }

    public toggleQueue(): void {
        this._isQueueShown = !this._isQueueShown;
    }
}
