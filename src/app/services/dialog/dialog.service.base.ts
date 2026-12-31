import { RadioStationData } from './radio-station-data';
import { PlaylistModel } from '../playlist/playlist-model';
import { TrackModel } from '../track/track-model';
import { AlbumModel } from '../album/album-model';
import { ArtistModel } from '../artist/artist-model';

export abstract class DialogServiceBase {
    public abstract showConfirmationDialogAsync(dialogTitle: string, dialogText: string): Promise<boolean>;
    public abstract showInputDialogAsync(
        dialogTitle: string,
        placeHolderText: string,
        inputText: string,
        invalidCharacters: string[],
    ): Promise<string>;
    public abstract showErrorDialog(errorText: string): void;
    public abstract showInfoDialog(infoText: string): void;
    public abstract showLicenseDialog(): void;
    public abstract showRadioStationDialogAsync(dialogTitle: string, name: string, url: string): Promise<RadioStationData | undefined>;
    public abstract showEditPlaylistDialogAsync(playlist: PlaylistModel): Promise<void>;
    public abstract showCreatePlaylistDialogAsync(): Promise<void>;
    public abstract showCreateSmartPlaylistDialogAsync(): Promise<void>;
    public abstract showEditColumnsDialogAsync(): Promise<void>;
    public abstract showEqualizerDialogAsync(): Promise<void>;
    public abstract showEditTracksAsync(tracks: TrackModel[]): Promise<boolean>;
    public abstract showEditAlbumsAsync(albums: AlbumModel[]): Promise<void>;
    public abstract showEditArtistAsync(artist: ArtistModel): Promise<void>;
    public abstract showTrackInformationAsync(track: TrackModel): Promise<void>;
    public abstract cannotPlayAudioFileAsync(): Promise<void>;
}
