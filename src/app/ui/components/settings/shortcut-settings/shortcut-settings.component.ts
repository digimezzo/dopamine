import { Component, ViewEncapsulation } from '@angular/core';
import { KeyboardShortcut } from '../../../../common/keyboard-shortcut';
import { SettingsBase } from '../../../../common/settings/settings.base';

type ShortcutSetting =
    | 'searchShortcut'
    | 'refreshCollectionShortcut'
    | 'skipBackwardShortcut'
    | 'skipForwardShortcut'
    | 'previousTrackShortcut'
    | 'nextTrackShortcut';

@Component({
    selector: 'app-shortcut-settings',
    host: { style: 'display: block; width: 100%;' },
    templateUrl: './shortcut-settings.component.html',
    encapsulation: ViewEncapsulation.None,
    standalone: false,
})
export class ShortcutSettingsComponent {
    public error: 'shortcut-invalid' | 'shortcut-conflict' | undefined;

    public constructor(public settings: SettingsBase) {}

    public format(shortcut: string): string {
        return KeyboardShortcut.format(shortcut);
    }

    public capture(event: KeyboardEvent, setting: ShortcutSetting): void {
        event.stopPropagation();
        if (event.code === 'Tab') return;
        event.preventDefault();
        if (event.repeat) return;
        if (event.code === 'Escape') {
            (event.target as HTMLElement).blur();
            this.error = undefined;
            return;
        }
        if (['Control', 'Meta', 'Alt', 'AltGraph', 'Shift'].includes(event.key)) return;

        const shortcut = KeyboardShortcut.fromEvent(event);
        if (shortcut === undefined) {
            this.error = 'shortcut-invalid';
            return;
        }

        const shortcutSettings: ShortcutSetting[] = [
            'searchShortcut',
            'refreshCollectionShortcut',
            'skipBackwardShortcut',
            'skipForwardShortcut',
            'previousTrackShortcut',
            'nextTrackShortcut',
        ];
        if (shortcutSettings.some((shortcutSetting) => shortcutSetting !== setting && shortcut === this.settings[shortcutSetting])) {
            this.error = 'shortcut-conflict';
            return;
        }

        this.settings[setting] = shortcut;
        this.error = undefined;
    }
}
