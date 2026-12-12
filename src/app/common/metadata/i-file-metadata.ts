import { ExtendedTagsPatch, MetadataReadOptions } from '../../../../main/metadata/music-metadata-adapter';

export interface IFileMetadata {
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
    // As read: the tags present. Set a tag to null to remove it on save.
    extendedTags: ExtendedTagsPatch;

    save(): Promise<void>;
    loadAsync(options?: MetadataReadOptions): Promise<void>;
}
