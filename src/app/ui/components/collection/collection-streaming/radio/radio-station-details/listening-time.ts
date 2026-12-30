export interface ListeningTimePart {
    value: string;
    unit: string;
}

// Hours and minutes with the units of the given language. Empty below one minute.
export function getListeningTimeParts(totalSeconds: number, language: string): ListeningTimePart[] {
    const totalMinutes: number = Math.floor(totalSeconds / 60);
    const hours: number = Math.floor(totalMinutes / 60);
    const minutes: number = totalMinutes % 60;
    const parts: ListeningTimePart[] = [];

    if (hours > 0) {
        parts.push(getPart(hours, 'hour', language));
    }

    if (minutes > 0) {
        parts.push(getPart(minutes, 'minute', language));
    }

    return parts;
}

function getPart(amount: number, unit: 'hour' | 'minute', language: string): ListeningTimePart {
    const parts: Intl.NumberFormatPart[] = new Intl.NumberFormat(language, { style: 'unit', unit, unitDisplay: 'short' }).formatToParts(
        amount,
    );

    return {
        value: parts
            .filter((x) => x.type !== 'unit' && x.type !== 'literal')
            .map((x) => x.value)
            .join(''),
        unit: parts.find((x) => x.type === 'unit')?.value ?? '',
    };
}
