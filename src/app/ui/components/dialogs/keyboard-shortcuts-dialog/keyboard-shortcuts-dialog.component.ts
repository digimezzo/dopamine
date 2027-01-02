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
            ['Ctrl/Cmd+Shift+← / →', 'shortcut-headers'],
            ['Ctrl/Cmd+← / →', 'shortcut-sections'],
            ['Ctrl/Cmd+↓ / ↑', 'shortcut-player-focus'],
            ['Ctrl/Cmd+Q', 'playback-queue'],
            ['Ctrl/Cmd+J', 'jump-to-playing-song'],
            [KeyboardShortcut.format(settings.searchShortcut), 'shortcut-search'],
            ['Alt+F / F11', 'now-playing'],
            ['Ctrl/Cmd+Space', 'play', 'pause'],
            ['Shift+← / →', 'previous', 'next'],
            ['Ctrl/Cmd+L', 'shortcut-repeat-one'],
            ['Ctrl/Cmd+R', 'shuffle'],
            ['Ctrl/Cmd+M', 'mute', 'unmute'],
            ['Ctrl/Cmd+Shift+↑ / ↓', 'volume'],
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
        const query = this.query.toLowerCase().replace(/\s/g, '').replace('ctrl+', 'ctrl/cmd+');
        return this.shortcuts.filter(({ keys, action }) => (keys + action).toLowerCase().replace(/\s/g, '').includes(query));
    }
}
