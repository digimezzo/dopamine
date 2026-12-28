import { MatDialogRef } from '@angular/material/dialog';
import { EditSmartPlaylistDialogComponent } from './edit-smart-playlist-dialog.component';
import { IMock, Mock } from 'typemoq';
import { TranslatorServiceBase } from '../../../../services/translator/translator.service.base';
import { PlaylistServiceBase } from '../../../../services/playlist/playlist.service.base';
import { FileAccessBase } from '../../../../common/io/file-access.base';
import { TextSanitizer } from '../../../../common/text-sanitizer';
import { Logger } from '../../../../common/logger';
import { SmartPlaylistParser } from '../../../../services/playlist/smart-playlist-parser';
import { DesktopBase } from '../../../../common/io/desktop.base';
import { PlaylistFileManager } from '../../../../services/playlist/playlist-file-manager';
import { SettingsBase } from '../../../../common/settings/settings.base';

describe('EditSmartPlaylistDialogComponent', () => {
    let component: EditSmartPlaylistDialogComponent;
    const dataMock: any = { inputText: '' };
    let dialogRefMock: IMock<MatDialogRef<EditSmartPlaylistDialogComponent>>;
    let translatorServiceMock: IMock<TranslatorServiceBase>;
    let playlistServiceMock: IMock<PlaylistServiceBase>;
    let fileAccessMock: IMock<FileAccessBase>;
    let textSanitizerMock: IMock<TextSanitizer>;
    let loggerMock: IMock<Logger>;
    let smartPlaylistParserMock: IMock<SmartPlaylistParser>;
    let settingsMock: IMock<SettingsBase>;
    let desktopMock: IMock<DesktopBase>;
    let playlistFileManagerMock: IMock<PlaylistFileManager>;

    beforeEach(() => {
        dialogRefMock = Mock.ofType<MatDialogRef<EditSmartPlaylistDialogComponent>>();
        translatorServiceMock = Mock.ofType<TranslatorServiceBase>();
        playlistServiceMock = Mock.ofType<PlaylistServiceBase>();
        fileAccessMock = Mock.ofType<FileAccessBase>();
        textSanitizerMock = Mock.ofType<TextSanitizer>();
        loggerMock = Mock.ofType<Logger>();
        smartPlaylistParserMock = Mock.ofType<SmartPlaylistParser>();
        settingsMock = Mock.ofType<SettingsBase>();
        desktopMock = Mock.ofType<DesktopBase>();
        playlistFileManagerMock = Mock.ofType<PlaylistFileManager>();

        component = new EditSmartPlaylistDialogComponent(
            dataMock,
            dialogRefMock.object,
            translatorServiceMock.object,
            playlistServiceMock.object,
            fileAccessMock.object,
            textSanitizerMock.object,
            loggerMock.object,
            smartPlaylistParserMock.object,
            desktopMock.object,
            playlistFileManagerMock.object,
            settingsMock.object,
        );
    });

    describe('constructor', () => {
        it('should create', () => {
            // Arrange, Act, Assert
            expect(component).toBeDefined();
        });

        it('should include bpm field', () => {
            // Arrange, Act
            const bpmField = component.fields.find((f) => f.name === 'bpm');

            // Assert
            expect(bpmField).toBeDefined();
            expect(bpmField?.type).toBe('number');
        });
    });
});
