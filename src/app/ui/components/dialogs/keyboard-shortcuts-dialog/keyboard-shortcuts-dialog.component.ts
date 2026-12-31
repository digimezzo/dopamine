import { Component } from '@angular/core';
import { SettingsBase } from '../../../../common/settings/settings.base';
import { KeyboardShortcut } from '../../../../common/keyboard-shortcut';
import { TranslatorServiceBase } from '../../../../services/translator/translator.service.base';

@Component({
    selector: 'app-keyboard-shortcuts-dialog',
    templateUrl: './keyboard-shortcuts-dialog.component.html',
    standalone: false,
})
export class KeyboardShortcutsDialogComponent {
    public query: string = '';
    public readonly shortcuts: { keys: string; action: string }[];

    public constructor(settings: SettingsBase, translator: TranslatorServiceBase) {
        const bindings = [
            ['Ctrl+Shift+← / →', 'shortcut-headers'],
            ['Ctrl+← / →', 'shortcut-sections'],
            ['Ctrl+↓ / ↑', 'shortcut-player-focus'],
            ['Ctrl+Q', 'playback-queue'],
            ['Ctrl+J', 'jump-to-playing-song'],
            [KeyboardShortcut.format(settings.searchShortcut), 'shortcut-search'],
            ['Ctrl+F', 'now-playing'],
            ['Ctrl+Space', 'play', 'pause'],
            ['Shift+← / →', 'previous', 'next'],
            [KeyboardShortcut.format(settings.previousTrackShortcut), 'shortcut-previous-song'],
            [KeyboardShortcut.format(settings.nextTrackShortcut), 'shortcut-next-song'],
            ['Ctrl+L', 'shortcut-repeat-one'],
            ['Ctrl+R', 'shuffle'],
            ['Ctrl+M', 'mute', 'unmute'],
            ['Ctrl+Shift+↑ / ↓', 'volume'],
            [KeyboardShortcut.format(settings.skipBackwardShortcut), 'shortcut-skip-back-10-seconds'],
            [KeyboardShortcut.format(settings.skipForwardShortcut), 'shortcut-skip-forward-10-seconds'],
            [KeyboardShortcut.format(settings.refreshCollectionShortcut), 'refresh'],
            ['Shift+F10', 'shortcut-context-menu'],
            ['Esc', 'close'],
            ['?', 'keyboard-shortcuts'],
        ];
        this.shortcuts = bindings.map(([keys, ...labels]) => ({
            keys,
            action: labels.map((label) => translator.get(label)).join(' / '),
        }));
    }

    public get matches(): { keys: string; action: string }[] {
        const query = this.query.toLowerCase().replace(/\s/g, '');
        return this.shortcuts.filter(({ keys, action }) => (keys + action).toLowerCase().replace(/\s/g, '').includes(query));
    }
}
