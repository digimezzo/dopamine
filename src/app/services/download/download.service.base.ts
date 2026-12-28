import { OnlineArtist, OnlineSimilarArtist } from './online-artist';

export abstract class DownloadServiceBase {
    // Gets artist information for a (possibly misspelled) artist name, preferring a biography in the given language.
    public abstract getArtistAsync(artistName: string, languageCode: string): Promise<OnlineArtist | undefined>;

    public abstract getSimilarArtistsAsync(artistName: string): Promise<OnlineSimilarArtist[]>;

    // Gets the MusicBrainz ID for exactly this artist name. Returns an empty string if not found.
    public abstract getArtistMusicBrainzIdAsync(artistName: string): Promise<string>;

    // Returns an empty list if no images are found. The MusicBrainz ID can be empty.
    public abstract getArtistImageUrlsAsync(artistName: string, musicBrainzId: string): Promise<string[]>;

    // Returns an empty string if no artwork is found.
    public abstract getAlbumArtworkUrlAsync(artistName: string, albumTitle: string): Promise<string>;
}
