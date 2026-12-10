import type { TagText } from 'musicbrainz-api/tags';

/**
 * Reads the values of a musicbrainz-api tag patch, where a tag can be text or a list, and null when MusicBrainz has no value.
 */
export class TagPatchReader {
    public static text(value: TagText | undefined): string {
        return Array.isArray(value) ? value.join('; ') : (value ?? '');
    }

    public static list(value: TagText | undefined): string[] {
        if (value === undefined || value === null) {
            return [];
        }

        return Array.isArray(value) ? [...value] : [value];
    }

    // A MusicBrainz date is YYYY, YYYY-MM or YYYY-MM-DD.
    public static year(date: TagText | undefined): number {
        const year: number = parseInt(TagPatchReader.text(date).substring(0, 4), 10);

        return isNaN(year) ? 0 : year;
    }
}
