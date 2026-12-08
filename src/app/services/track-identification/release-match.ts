/**
 * The identified recording as it appears on one release. A number of 0 or an empty text means unknown.
 */
export interface ReleaseMatch {
    releaseId: string;
    releaseGroupId: string;
    releaseTrackId: string;
    trackTitle: string;
    album: string;
    albumArtists: string[];
    albumArtistIds: string[];
    year: number;
    trackNumber: number;
    trackCount: number;
    discNumber: number;
    // As MusicBrainz names them, e.g. ["Album", "Compilation"].
    releaseTypes: string[];
    releaseStatus: string;
    releaseCountry: string;
    // The format of the medium holding the track, e.g. "CD", "12\" Vinyl" or "Digital Media".
    releaseFormat: string;
    barcode: string;
}
