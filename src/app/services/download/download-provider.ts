import { OnlineArtist } from './online-artist';

// Implement this interface to add an online source to the DownloadService.
// A provider only implements the methods for what it can supply.
export interface DownloadProvider {
    // Unique id of the download provider (e.g. 'lastfm')
    readonly id: string;

    // False when the provider is missing what it needs, such as an API key. It is then not asked for anything.
    isAvailable(): boolean;

    // Returns undefined if the artist is not found. Throws if the request fails.
    getArtistAsync?(artistName: string, correctName: boolean, languageCode: string): Promise<OnlineArtist | undefined>;

    // Returns an empty string if no artwork is found. Throws if the request fails.
    getAlbumArtworkUrlAsync?(artistName: string, albumTitle: string): Promise<string>;

    // Returns an empty list if no images are found. The MusicBrainz ID can be empty. Throws if the request fails.
    getArtistImageUrlsAsync?(artistName: string, musicBrainzId: string): Promise<string[]>;
}
