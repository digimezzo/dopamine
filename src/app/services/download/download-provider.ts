import { OnlineArtist } from './online-artist';

// Implement this interface to add an online source to the DownloadService.
export interface DownloadProvider {
    // Unique id of the download provider (e.g. 'lastfm')
    readonly id: string;

    // False when the provider is missing what it needs, such as an API key. It is then not asked for anything.
    isAvailable(): boolean;

    // Returns undefined if the artist is not found. Throws if the request fails.
    getArtistAsync(artistName: string, correctName: boolean, languageCode: string): Promise<OnlineArtist | undefined>;

    // Returns an empty string if no artwork is found. Throws if the request fails.
    getAlbumArtworkUrlAsync(artistName: string, albumTitle: string): Promise<string>;
}
