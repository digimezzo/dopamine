import { MatDialogRef } from '@angular/material/dialog';
import { IMock, It, Mock, Times } from 'typemoq';
import { of } from 'rxjs';
import { DialogServiceBase } from '../../../../services/dialog/dialog.service.base';
import { PlaylistExistsError } from '../../../../services/playlist/playlist-exists-error';
import { EditPlaylistDialogComponent } from './edit-playlist-dialog.component';
import { PlaylistServiceBase } from '../../../../services/playlist/playlist.service.base';
import { TranslatorServiceBase } from '../../../../services/translator/translator.service.base';
import { DesktopBase } from '../../../../common/io/desktop.base';
import { SettingsBase } from '../../../../common/settings/settings.base';

describe('EditPlaylistDialogComponent', () => {
    let component: EditPlaylistDialogComponent;
    const dataMock: any = { inputText: '' };
    let dialogRefMock: IMock<MatDialogRef<EditPlaylistDialogComponent>>;
    let playlistServiceMock: IMock<PlaylistServiceBase>;
    let translatorServiceMock: IMock<TranslatorServiceBase>;
    let settingsMock: IMock<SettingsBase>;
    let desktopMock: IMock<DesktopBase>;
    let dialogServiceMock: IMock<DialogServiceBase>;

    beforeEach(() => {
        dialogRefMock = Mock.ofType<MatDialogRef<EditPlaylistDialogComponent>>();
        playlistServiceMock = Mock.ofType<PlaylistServiceBase>();
        translatorServiceMock = Mock.ofType<TranslatorServiceBase>();
        settingsMock = Mock.ofType<SettingsBase>();
        desktopMock = Mock.ofType<DesktopBase>();
        dialogServiceMock = Mock.ofType<DialogServiceBase>();

        component = new EditPlaylistDialogComponent(
            dataMock,
            dialogRefMock.object,
            playlistServiceMock.object,
            translatorServiceMock.object,
            desktopMock.object,
            dialogServiceMock.object,
            settingsMock.object,
        );
    });

    describe('constructor', () => {
        it('should create', () => {
            // Arrange, Act, Assert
            expect(component).toBeDefined();
        });
    });

    describe('ngOnInit', () => {
        it.each([
            [new PlaylistExistsError('Jazz.m3u'), Times.once()],
            [new Error('Disk is full'), Times.never()],
        ])('should only report that the playlist exists for that error (%s)', async (error: Error, times: Times) => {
            const data: any = { playlist: { name: 'Rock', imagePath: '' } };
            translatorServiceMock.setup((x) => x.getAsync('playlist-exists')).returns(() => Promise.resolve('exists'));
            playlistServiceMock.setup((x) => x.updatePlaylistDetailsAsync(It.isAny(), It.isAny(), It.isAny())).throws(error);
            dialogRefMock.setup((x) => x.afterClosed()).returns(() => of(true));
            component = new EditPlaylistDialogComponent(
                data,
                dialogRefMock.object,
                playlistServiceMock.object,
                translatorServiceMock.object,
                desktopMock.object,
                dialogServiceMock.object,
                settingsMock.object,
            );

            component.ngOnInit();
            await new Promise((resolve) => setTimeout(resolve));

            dialogServiceMock.verify((x) => x.showErrorDialog('exists'), times);
        });
    });
});
