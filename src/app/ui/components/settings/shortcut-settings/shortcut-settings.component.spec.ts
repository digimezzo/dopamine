import { SettingsMock } from '../../../../testing/settings-mock';
import { ShortcutSettingsComponent } from './shortcut-settings.component';

describe('ShortcutSettingsComponent', () => {
    let settings: SettingsMock;
    let component: ShortcutSettingsComponent;
    let input: HTMLInputElement;

    beforeEach(() => {
        settings = new SettingsMock();
        component = new ShortcutSettingsComponent(settings);
        input = document.createElement('input');
        document.body.appendChild(input);
        input.focus();
        input.addEventListener('keydown', (event) => component.capture(event, 'searchShortcut'));
    });

    afterEach(() => input.remove());

    function press(options: KeyboardEventInit): KeyboardEvent {
        const event = new KeyboardEvent('keydown', { ...options, bubbles: true, cancelable: true });
        input.dispatchEvent(event);
        return event;
    }

    it('captures a new shortcut without propagating it to document handlers', () => {
        const listener = jest.fn();
        document.addEventListener('keydown', listener);
        press({ code: 'AltLeft', key: 'Alt', altKey: true });
        expect(component.error).toBeUndefined();
        const event = press({ code: 'KeyS', key: 'S', altKey: true, shiftKey: true });
        document.removeEventListener('keydown', listener);

        expect(settings.searchShortcut).toBe('Alt+Shift+KeyS');
        expect(event.defaultPrevented).toBe(true);
        expect(listener).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(input);
    });

    it('rejects a conflicting shortcut and leaves the previous assignment intact', () => {
        press({ code: 'F5', key: 'F5' });
        expect(settings.searchShortcut).toBe('Ctrl+KeyF');
        expect(component.error).toBe('shortcut-conflict');
    });

    it('rejects a shortcut already assigned to a seek action', () => {
        press({ code: 'ArrowRight', key: 'ArrowRight' });
        expect(settings.searchShortcut).toBe('Ctrl+KeyF');
        expect(component.error).toBe('shortcut-conflict');
    });

    it('captures an arrow shortcut after its default assignment is changed', () => {
        settings.skipForwardShortcut = 'Alt+ArrowRight';
        press({ code: 'ArrowRight', key: 'ArrowRight' });
        expect(settings.searchShortcut).toBe('ArrowRight');
        expect(component.error).toBeUndefined();
    });

    it('records the key from the active keyboard layout', () => {
        press({ code: 'KeyA', key: 'q', ctrlKey: true });
        expect(settings.searchShortcut).toBe('Ctrl+KeyQ');
        expect(component.format(settings.searchShortcut)).toBe('Ctrl/Cmd + Q');
        expect(component.error).toBeUndefined();
    });

    it('rejects unmodified typing keys and permits tab to leave the field', () => {
        press({ code: 'KeyA', key: 'A', shiftKey: true });
        expect(settings.searchShortcut).toBe('Ctrl+KeyF');
        expect(component.error).toBe('shortcut-invalid');
        press({ code: 'KeyQ', key: 'a', ctrlKey: true });
        expect(settings.searchShortcut).toBe('Ctrl+KeyF');
        expect(component.error).toBe('shortcut-invalid');
        expect(press({ code: 'Tab', key: 'Tab' }).defaultPrevented).toBe(false);
    });

    it('cancels recording on Escape', () => {
        press({ code: 'Escape', key: 'Escape' });
        expect(document.activeElement).not.toBe(input);
        expect(settings.searchShortcut).toBe('Ctrl+KeyF');
    });
});
