import { Injectable } from '@angular/core';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { ConfirmationDialogComponent } from '../../ui/components/dialogs/confirmation-dialog/confirmation-dialog.component';
import { EditColumnsDialogComponent } from '../../ui/components/dialogs/edit-columns-dialog/edit-columns-dialog.component';
import { EditPlaylistDialogComponent } from '../../ui/components/dialogs/edit-playlist-dialog/edit-playlist-dialog.component';
import { ErrorDialogComponent } from '../../ui/components/dialogs/error-dialog/error-dialog.component';
import { InputDialogComponent } from '../../ui/components/dialogs/input-dialog/input-dialog.component';
import { LicenseDialogComponent } from '../../ui/components/dialogs/license-dialog/license-dialog.component';
import { PlaylistModel } from '../playlist/playlist-model';
import { PlaylistModelFactory } from '../playlist/playlist-model-factory';
import { ConfirmationData } from './confirmation-data';
import { ErrorData } from './error-data';
import { InputData } from './input-data';
import { PlaylistData } from './playlist-data';
import { RadioStationData } from './radio-station-data';
import { RadioStationDialogComponent } from '../../ui/components/dialogs/radio-station-dialog/radio-station-dialog.component';
import { DialogServiceBase } from './dialog.service.base';
import { TrackModel } from '../track/track-model';
import { EditTracksDialogComponent } from '../../ui/components/dialogs/edit-tracks-dialog/edit-tracks-dialog.component';
import { InfoDialogComponent } from '../../ui/components/dialogs/info-dialog/info-dialog.component';
import { TrackInformationDialogComponent } from '../../ui/components/dialogs/track-information-dialog/track-information-dialog.component';
import { InfoData } from './info-data';
import { TranslatorServiceBase } from '../translator/translator.service.base';
import { EditSmartPlaylistDialogComponent } from '../../ui/components/dialogs/edit-smart-playlist-dialog/edit-smart-playlist-dialog.component';
import { FileFormats } from '../../common/application/file-formats';
import { AlbumModel } from '../album/album-model';
import { EditAlbumDialogComponent } from '../../ui/components/dialogs/edit-album-dialog/edit-album-dialog.component';
import { ArtistModel } from '../artist/artist-model';
import { EditArtistDialogComponent } from '../../ui/components/dialogs/edit-artist-dialog/edit-artist-dialog.component';
import { EqualizerDialogComponent } from '../../ui/components/dialogs/equalizer-dialog/equalizer-dialog.component';

@Injectable()
export class DialogService implements DialogServiceBase {
    public constructor(
        private dialog: MatDialog,
        private playlistModelFactory: PlaylistModelFactory,
        private translatorService: TranslatorServiceBase,
    ) {}

    public async showConfirmationDialogAsync(dialogTitle: string, dialogText: string): Promise<boolean> {
        const dialogRef: MatDialogRef<ConfirmationDialogComponent, boolean> = this.dialog.open(ConfirmationDialogComponent, {
            width: '450px',
            data: new ConfirmationData(dialogTitle, dialogText),
        });

        const result: boolean | undefined = await dialogRef.afterClosed().toPromise();

        return result != undefined && result;
    }

    public async showInputDialogAsync(
        dialogTitle: string,
        placeHolderText: string,
        inputText: string,
        invalidCharacters: string[],
    ): Promise<string> {
        const inputData: InputData = new InputData(dialogTitle, inputText, placeHolderText, invalidCharacters);
        const dialogRef: MatDialogRef<InputDialogComponent> = this.dialog.open(InputDialogComponent, {
            width: '450px',
            data: inputData,
        });

        await dialogRef.afterClosed().toPromise();

        return inputData.inputText;
    }

    public async showRadioStationDialogAsync(dialogTitle: string, name: string, url: string): Promise<RadioStationData | undefined> {
        const dialogRef: MatDialogRef<RadioStationDialogComponent, RadioStationData> = this.dialog.open(RadioStationDialogComponent, {
            width: '450px',
            data: new RadioStationData(dialogTitle, name, url),
        });

        return await dialogRef.afterClosed().toPromise();
    }

    public showErrorDialog(errorText: string): void {
        this.dialog.open(ErrorDialogComponent, {
            width: '450px',
            data: new ErrorData(errorText, false),
        });
    }

    public showInfoDialog(infoText: string): void {
        this.dialog.open(InfoDialogComponent, {
            width: '450px',
            data: new InfoData(infoText),
        });
    }

    public showLicenseDialog(): void {
        this.dialog.open(LicenseDialogComponent, {
            width: '450px',
        });
    }

    public async showEditPlaylistDialogAsync(playlist: PlaylistModel): Promise<void> {
        if (playlist.path.endsWith(FileFormats.dspl)) {
            await this.showEditSmartPlaylistDialogAsync(playlist);
            return;
        }

        const playlistData = new PlaylistData(playlist);
        const dialogRef: MatDialogRef<EditPlaylistDialogComponent> = this.dialog.open(EditPlaylistDialogComponent, {
            width: '450px',
            data: playlistData,
        });

        await dialogRef.afterClosed().toPromise();
    }

    public async showEditSmartPlaylistDialogAsync(playlist: PlaylistModel): Promise<void> {
        const playlistData = new PlaylistData(playlist);
        const dialogRef: MatDialogRef<EditSmartPlaylistDialogComponent> = this.dialog.open(EditSmartPlaylistDialogComponent, {
            width: '750px',
            data: playlistData,
        });

        await dialogRef.afterClosed().toPromise();
    }

    public async showCreatePlaylistDialogAsync(): Promise<void> {
        const defaultPlaylist: PlaylistModel = this.playlistModelFactory.createDefault();
        const playlistData: PlaylistData = new PlaylistData(defaultPlaylist);
        const dialogRef: MatDialogRef<EditPlaylistDialogComponent> = this.dialog.open(EditPlaylistDialogComponent, {
            width: '450px',
            data: playlistData,
        });

        await dialogRef.afterClosed().toPromise();
    }

    public async showCreateSmartPlaylistDialogAsync(): Promise<void> {
        const defaultPlaylist: PlaylistModel = this.playlistModelFactory.createDefault();
        const playlistData: PlaylistData = new PlaylistData(defaultPlaylist);
        const dialogRef: MatDialogRef<EditSmartPlaylistDialogComponent> = this.dialog.open(EditSmartPlaylistDialogComponent, {
            width: '750px',
            data: playlistData,
        });

        await dialogRef.afterClosed().toPromise();
    }

    public async showEditColumnsDialogAsync(): Promise<void> {
        const dialogRef: MatDialogRef<EditColumnsDialogComponent> = this.dialog.open(EditColumnsDialogComponent, {
            width: '450px',
        });

        await dialogRef.afterClosed().toPromise();
    }

    public async showEqualizerDialogAsync(): Promise<void> {
        const dialogRef: MatDialogRef<EqualizerDialogComponent> = this.dialog.open(EqualizerDialogComponent, {
            width: '520px',
        });

        await dialogRef.afterClosed().toPromise();
    }

    public async showEditTracksAsync(tracks: TrackModel[]): Promise<boolean> {
        const dialogRef: MatDialogRef<EditTracksDialogComponent, boolean> = this.dialog.open(EditTracksDialogComponent, {
            data: tracks,
        });

        const result: boolean | undefined = await dialogRef.afterClosed().toPromise();

        return result != undefined && result;
    }

    public async showEditAlbumsAsync(albums: AlbumModel[]): Promise<void> {
        const dialogRef: MatDialogRef<EditAlbumDialogComponent> = this.dialog.open(EditAlbumDialogComponent, {
            width: '450px',
            data: albums,
        });

        await dialogRef.afterClosed().toPromise();
    }

    public async showEditArtistAsync(artist: ArtistModel): Promise<void> {
        const dialogRef: MatDialogRef<EditArtistDialogComponent> = this.dialog.open(EditArtistDialogComponent, {
            data: artist,
            width: '684px',
        });

        await dialogRef.afterClosed().toPromise();
    }

    public async showTrackInformationAsync(track: TrackModel): Promise<void> {
        const dialogRef: MatDialogRef<TrackInformationDialogComponent> = this.dialog.open(TrackInformationDialogComponent, {
            width: '550px',
            data: track,
        });

        await dialogRef.afterClosed().toPromise();
    }

    public async cannotPlayAudioFileAsync(): Promise<void> {
        const message: string = await this.translatorService.getAsync('cannot-play-audio-file');
        this.showErrorDialog(message);
    }
}
