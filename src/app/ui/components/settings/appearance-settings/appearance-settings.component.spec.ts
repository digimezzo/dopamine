import { IMock, Mock, Times } from 'typemoq';
import { AppearanceSettingsComponent } from './appearance-settings.component';
import { AppearanceServiceBase } from '../../../../services/appearance/appearance.service.base';
import { TranslatorServiceBase } from '../../../../services/translator/translator.service.base';
import { SettingsBase } from '../../../../common/settings/settings.base';
import { DesktopBase } from '../../../../common/io/desktop.base';
import { AudioVisualizerServiceBase } from '../../../../services/audio-visualizer/audio-visualizer.service.base';
import { IpcProxyBase } from '../../../../common/io/ipc-proxy.base';

describe('AppearanceSettingsComponent', () => {
    let appearanceServiceMock: IMock<AppearanceServiceBase>;
    let translatorServiceMock: IMock<TranslatorServiceBase>;
    let audioVisualizerServiceMock: IMock<AudioVisualizerServiceBase>;
    let settingsMock: IMock<SettingsBase>;
    let desktopMock: IMock<DesktopBase>;

    let component: AppearanceSettingsComponent;

    beforeEach(() => {
        appearanceServiceMock = Mock.ofType<AppearanceServiceBase>();
        translatorServiceMock = Mock.ofType<TranslatorServiceBase>();
        audioVisualizerServiceMock = Mock.ofType<AudioVisualizerServiceBase>();
        settingsMock = Mock.ofType<SettingsBase>();
        desktopMock = Mock.ofType<DesktopBase>();

        appearanceServiceMock.setup((x) => x.themesDirectoryPath).returns(() => '/my/path');
        translatorServiceMock.setup((x) => x.translationsDirectoryPath).returns(() => '/my/translations');

        component = new AppearanceSettingsComponent(
            appearanceServiceMock.object,
            translatorServiceMock.object,
            audioVisualizerServiceMock.object,
            settingsMock.object,
            desktopMock.object,
            Mock.ofType<IpcProxyBase>().object,
        );
    });

    describe('constructor', () => {
        it('should create', () => {
            // Arrange, Act, Assert
            expect(component).toBeDefined();
        });

        it('should define appearanceService', () => {
            // Arrange, Act, Assert
            expect(component.appearanceService).toBeDefined();
        });

        it('should define translatorService', () => {
            // Arrange, Act, Assert
            expect(component.translatorService).toBeDefined();
        });

        it('should define audioVisualizerService', () => {
            // Arrange, Act, Assert
            expect(component.audioVisualizerService).toBeDefined();
        });

        it('should define settings', () => {
            // Arrange, Act, Assert
            expect(component.settings).toBeDefined();
        });
    });

    describe('ngOnDestroy', () => {
        it('should stop watching of the themes directory', () => {
            // Arrange, Act
            component.ngOnDestroy();

            // Assert
            appearanceServiceMock.verify((x) => x.stopWatchingThemesDirectory(), Times.once());
        });
    });

    describe('ngOnInit', () => {
        it('should start watching of the themes directory', () => {
            // Arrange, Act
            component.ngOnInit();

            // Assert
            appearanceServiceMock.verify((x) => x.startWatchingThemesDirectory(), Times.once());
        });
    });

    describe('openThemesDirectory', () => {
        it('should open the themes directory', async () => {
            // Arrange, Act
            await component.openThemesDirectoryAsync();

            // Assert
            desktopMock.verify((x) => x.openPathAsync('/my/path'), Times.once());
        });
    });

    describe('openTranslationsDirectory', () => {
        it('should open the translations directory', async () => {
            await component.openTranslationsDirectoryAsync();

            desktopMock.verify((x) => x.openPathAsync('/my/translations'), Times.once());
        });
    });
});
