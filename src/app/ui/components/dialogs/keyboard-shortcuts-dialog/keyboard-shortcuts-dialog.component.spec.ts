import { TranslatorServiceBase } from '../../../../services/translator/translator.service.base';
import { SettingsMock } from '../../../../testing/settings-mock';
import { KeyboardShortcutsDialogComponent } from './keyboard-shortcuts-dialog.component';

it('filters shortcuts by action and configured key combination', () => {
    const settings = new SettingsMock();
    settings.searchShortcut = 'Alt+KeyB';
    const translator = { get: (key: string) => key } as unknown as TranslatorServiceBase;
    const dialog = new KeyboardShortcutsDialogComponent(settings, translator);

    dialog.query = 'alt + b';
    expect(dialog.matches).toEqual([{ keys: 'Alt + B', action: 'shortcut-search' }]);
    for (const action of ['previous', 'next']) {
        dialog.query = action;
        expect(dialog.matches).toEqual([{ keys: 'Shift+← / →', action: 'previous / next' }]);
    }
    dialog.query = 'MUTE';
    expect(dialog.matches.map((item) => item.keys)).toEqual(['Ctrl/Cmd+M']);
    dialog.query = 'ctrl+m';
    expect(dialog.matches.map((item) => item.keys)).toEqual(['Ctrl/Cmd+M']);
    expect(dialog.shortcuts.every(({ keys }) => !keys.includes('Ctrl+'))).toBe(true);
    dialog.query = 'missing shortcut';
    expect(dialog.matches).toHaveLength(0);
});
