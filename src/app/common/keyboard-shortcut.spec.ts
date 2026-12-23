import { KeyboardShortcut } from './keyboard-shortcut';

describe('KeyboardShortcut', () => {
    it('matches either Ctrl or Command but not extra modifiers', () => {
        expect(KeyboardShortcut.matches(new KeyboardEvent('keydown', { code: 'KeyF', key: 'f', ctrlKey: true }), 'Ctrl+KeyF')).toBe(true);
        expect(KeyboardShortcut.matches(new KeyboardEvent('keydown', { code: 'KeyF', key: 'f', metaKey: true }), 'Ctrl+KeyF')).toBe(true);
        expect(KeyboardShortcut.matches(new KeyboardEvent('keydown', { code: 'KeyF', key: 'F', ctrlKey: true, shiftKey: true }), 'Ctrl+KeyF')).toBe(false);
    });

    it('does not capture typing, composition, or the select-all shortcut', () => {
        expect(KeyboardShortcut.fromEvent(new KeyboardEvent('keydown', { code: 'KeyA', key: 'A', shiftKey: true }))).toBeUndefined();
        expect(KeyboardShortcut.fromEvent(new KeyboardEvent('keydown', { code: 'KeyQ', key: 'a', metaKey: true }))).toBeUndefined();
        expect(KeyboardShortcut.fromEvent(new KeyboardEvent('keydown', { code: 'KeyF', key: 'f', ctrlKey: true, isComposing: true }))).toBeUndefined();
    });

    it('captures and matches the actual key on a non-QWERTY layout', () => {
        const q = new KeyboardEvent('keydown', { code: 'KeyA', key: 'q', ctrlKey: true });
        expect(KeyboardShortcut.fromEvent(q)).toBe('Ctrl+KeyQ');
        expect(KeyboardShortcut.format('Ctrl+KeyQ')).toBe('Ctrl/Cmd + Q');
        expect(KeyboardShortcut.matches(q, 'Ctrl+KeyQ')).toBe(true);
        expect(KeyboardShortcut.matches(new KeyboardEvent('keydown', { code: 'KeyQ', key: 'a', ctrlKey: true }), 'Ctrl+KeyQ')).toBe(false);
        expect(KeyboardShortcut.fromEvent(new KeyboardEvent('keydown', { code: 'KeyQ', key: 'a', ctrlKey: true }))).toBeUndefined();
    });

    it('captures unmodified left and right arrow shortcuts', () => {
        expect(KeyboardShortcut.fromEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft', key: 'ArrowLeft' }))).toBe('ArrowLeft');
        expect(KeyboardShortcut.fromEvent(new KeyboardEvent('keydown', { code: 'ArrowRight', key: 'ArrowRight' }))).toBe('ArrowRight');
        expect(KeyboardShortcut.format('ArrowLeft')).toBe('←');
        expect(KeyboardShortcut.format('ArrowRight')).toBe('→');
    });

    it('supports shifted and non-ASCII characters, including the shortcut separator', () => {
        const plus = new KeyboardEvent('keydown', { code: 'Equal', key: '+', ctrlKey: true, shiftKey: true });
        const shortcut = KeyboardShortcut.fromEvent(plus)!;
        expect(KeyboardShortcut.format(shortcut)).toBe('Ctrl/Cmd + Shift + +');
        expect(KeyboardShortcut.matches(plus, shortcut)).toBe(true);
        expect(KeyboardShortcut.format(KeyboardShortcut.fromEvent(
            new KeyboardEvent('keydown', { code: 'Digit2', key: 'é', altKey: true }),
        )!)).toBe('Alt + É');
        expect(KeyboardShortcut.fromEvent(new KeyboardEvent('keydown', { code: 'F5', key: 'F5', shiftKey: true }))).toBe('Shift+F5');
    });
});
