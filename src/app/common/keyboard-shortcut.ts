export class KeyboardShortcut {
    public static fromEvent(event: KeyboardEvent): string | undefined {
        if (
            typeof event.key !== 'string' ||
            event.key === '' ||
            event.key === 'Unidentified' ||
            event.key === 'Dead' ||
            event.isComposing ||
            event.getModifierState('AltGraph') ||
            (event.ctrlKey && event.metaKey) ||
            ['ControlLeft', 'ControlRight', 'MetaLeft', 'MetaRight', 'AltLeft', 'AltRight', 'ShiftLeft', 'ShiftRight'].includes(event.code) ||
            ['Control', 'Meta', 'Alt', 'AltGraph', 'Shift', 'Escape', 'Tab', ' '].includes(event.key) ||
            ['Escape', 'Tab', 'Space'].includes(event.code)
        ) {
            return undefined;
        }

        const modifiers: string[] = [];
        if (event.ctrlKey || event.metaKey) modifiers.push('Ctrl');
        if (event.altKey) modifiers.push('Alt');
        if (event.shiftKey) modifiers.push('Shift');

        const key = this.normalizeKey(event.key);

        if (key === 'KeyA' && modifiers.length === 1 && modifiers[0] === 'Ctrl') {
            return undefined;
        }

        const isFunctionKey = /^F([1-9]|1[0-9]|2[0-4])$/.test(key);
        const isUnmodifiedArrow = modifiers.length === 0 && ['ArrowLeft', 'ArrowRight'].includes(key);
        if (!event.ctrlKey && !event.metaKey && !event.altKey && !isFunctionKey && !isUnmodifiedArrow) {
            return undefined;
        }

        return [...modifiers, key].join('+');
    }

    public static matches(event: KeyboardEvent, shortcut: string): boolean {
        return this.fromEvent(event) === shortcut;
    }

    public static format(shortcut: string): string {
        return shortcut
            .split('+')
            .map((part) => {
                if (part === 'Ctrl') return 'Ctrl/Cmd';
                if (/^Key[A-Z]$/.test(part)) return part.slice(3);
                if (/^Digit[0-9]$/.test(part)) return part.slice(5);
                if (part === 'ArrowLeft') return '←';
                if (part === 'ArrowRight') return '→';
                if (/^Char[0-9a-f]{1,6}$/i.test(part)) {
                    const codePoint = parseInt(part.slice(4), 16);
                    if (codePoint <= 0x10ffff) return String.fromCodePoint(codePoint);
                }
                return part;
            })
            .join(' + ');
    }

    private static normalizeKey(key: string): string {
        if ([...key].length !== 1) return key;

        const upper = key.toUpperCase();
        if (/^[A-Z]$/.test(upper)) return `Key${upper}`;
        if (/^[0-9]$/.test(key)) return `Digit${key}`;
        const character = [...upper].length === 1 ? upper : key;
        return `Char${character.codePointAt(0)!.toString(16)}`;
    }
}
