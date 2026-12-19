import { IMock, Mock } from 'typemoq';
import { SettingsBase } from '../../../../common/settings/settings.base';
import { WelcomeOnlineComponent } from './welcome-online.component';
import { UpdateService } from '../../../../services/update/update.service';

describe('WelcomeOnlineComponent', () => {
    let settingsMock: IMock<SettingsBase>;
    let updateServiceMock: IMock<UpdateService>;

    beforeEach(() => {
        settingsMock = Mock.ofType<SettingsBase>();
        updateServiceMock = Mock.ofType<UpdateService>();
    });

    describe('constructor', () => {
        it('should create', () => {
            // Arrange

            // Act
            const component: WelcomeOnlineComponent = new WelcomeOnlineComponent(updateServiceMock.object, settingsMock.object);

            // Assert
            expect(component).toBeDefined();
        });

        it('should define settings', () => {
            // Arrange
            const component: WelcomeOnlineComponent = new WelcomeOnlineComponent(updateServiceMock.object, settingsMock.object);

            // Act, Assert
            expect(component.settings).toBeDefined();
        });
    });
});
