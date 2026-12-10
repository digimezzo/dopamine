/** Tags Dopamine does not show but keeps, under music-metadata's common names. Absent means not tagged. */
export interface ExtendedTags {
    mbRecordingId?: string;
    mbWorkId?: string;
    acoustId?: string;
    mbReleaseId?: string;
    mbReleaseGroupId?: string;
    mbReleaseTrackId?: string;
    releaseCountry?: string;
    releaseStatus?: string;
    media?: string;
    barcode?: string;
    mbArtistId?: string[];
    isrcs?: string[];
    mbAlbumArtistId?: string[];
    releaseType?: string[];
    lyricists?: string[];
    writers?: string[];
    arrangers?: string[];
    producers?: string[];
    engineers?: string[];
    mixers?: string[];
    remixers?: string[];
}
export const extendedTagKeys: (keyof ExtendedTags)[];

/** A changed extended tag: its new value, or null to remove it. */
export type ExtendedTagsPatch = { [K in keyof ExtendedTags]?: ExtendedTags[K] | null };

/** Subset of the music-metadata common patch used by the tag editor. */
export interface MetadataPatch extends ExtendedTagsPatch {
    title?: string | null;
    artist?: string | null;
    artists?: string[];
    album?: string | null;
    albumArtist?: string | null;
    albumArtists?: string[];
    year?: number | null;
    genres?: string[];
    trackNumber?: number | null;
    trackTotal?: number | null;
    discNumber?: number | null;
    discTotal?: number | null;
    grouping?: string | null;
    comments?: string | null;
    composers?: string[];
    conductors?: string | null;
    bpm?: number | null;
    picture?: { data: Uint8Array; type: 'Cover (front)' }[] | null;
}
export function updateFile(path: string, patch: MetadataPatch, rating?: number): Promise<unknown>;

export interface FileMetadata {
    path: string;
    bitRate: number;
    sampleRate: number;
    durationInMilliseconds: number;
    title: string;
    album: string;
    albumArtists: string[];
    artists: string[];
    genres: string[];
    comment: string;
    grouping: string;
    year: number;
    trackNumber: number;
    trackCount: number;
    discNumber: number;
    discCount: number;
    lyrics: string;
    picture: Buffer | undefined;
    rating: number;
    composers: string[];
    conductor: string;
    beatsPerMinute: number;
    replayGainTrackGain: number;
    replayGainTrackPeak: number;
    replayGainAlbumGain: number;
    replayGainAlbumPeak: number;
    extendedTags: ExtendedTags;
}
/** Parsing choices for consumers that do not need duration analysis or artwork. */
export interface MetadataReadOptions {
    /** Defaults to true: analyse the audio when the headers do not provide a duration. Disable only when the consumer does not use duration. */
    duration?: boolean;
    /** Defaults to false. Skip artwork when the consumer only uses textual/technical metadata. */
    skipCovers?: boolean;
}
export function readMetadata(path: string, options?: MetadataReadOptions): Promise<FileMetadata>;
