import { TranslatorServiceBase } from '../../../../services/translator/translator.service.base';
import { SettingsMock } from '../../../../testing/settings-mock';
import { KeyboardShortcutsDialogComponent } from './keyboard-shortcuts-dialog.component';

it('filters shortcuts by action and configured key combination', () => {
    const settings = new SettingsMock();
    settings.searchShortcut = 'Alt+KeyB';
    settings.nextTrackShortcut = 'Ctrl+KeyN';
    const translator = { get: (key: string) => key } as unknown as TranslatorServiceBase;
    const dialog = new KeyboardShortcutsDialogComponent(settings, translator);

    dialog.query = 'alt + b';
    expect(dialog.matches).toEqual([{ keys: 'Alt + B', action: 'shortcut-search' }]);
    dialog.query = 'ctrl/cmd+n';
    expect(dialog.matches.map((item) => item.action)).toEqual(['shortcut-next-song']);
    dialog.query = 'MUTE';
    expect(dialog.matches.map((item) => item.keys)).toEqual(['Ctrl+M']);
    dialog.query = 'missing shortcut';
    expect(dialog.matches).toHaveLength(0);
});
