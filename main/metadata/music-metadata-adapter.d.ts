/** Subset of the music-metadata common patch used by the tag editor. */
export interface MetadataPatch {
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
    lyrics?: string | null;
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
}
/** Parsing choices for consumers that do not need duration analysis or artwork. */
export interface MetadataReadOptions {
    /** Defaults to true: analyse the audio when the headers do not provide a duration (a constant bitrate MPEG stream is estimated from the file size). Disable only when the consumer does not use duration. */
    duration?: boolean;
    /** Defaults to false. Skip artwork when the consumer only uses textual/technical metadata. */
    skipCovers?: boolean;
}
export function readMetadata(path: string, options?: MetadataReadOptions): Promise<FileMetadata>;

export interface AudioProperties {
    codec: string;
    bitRate: number;
    sampleRate: number;
    bitsPerSample: number;
    numberOfChannels: number;
    durationInMilliseconds: number;
    lossless: boolean | undefined;
}
/** Technical properties of the audio in a file. Properties which the file does not provide are 0, empty or undefined. */
export function readAudioProperties(path: string): Promise<AudioProperties>;
