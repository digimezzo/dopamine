import { PlaybackQueueDockService } from '../../../../services/playback-queue-dock/playback-queue-dock.service';
import { IMock, Mock, Times } from 'typemoq';
import { CollectionPlaybackPaneComponent } from './collection-playback-pane.component';
import { AppearanceServiceBase } from '../../../../services/appearance/appearance.service.base';
import { NavigationServiceBase } from '../../../../services/navigation/navigation.service.base';
import { SettingsBase } from '../../../../common/settings/settings.base';
import { DialogServiceBase } from '../../../../services/dialog/dialog.service.base';

describe('CollectionPlaybackPaneComponent', () => {
    let appearanceServiceMock: IMock<AppearanceServiceBase>;
    let settingsMock: IMock<SettingsBase>;
    let navigationServiceMock: IMock<NavigationServiceBase>;
    let dialogServiceMock: IMock<DialogServiceBase>;
    let component: CollectionPlaybackPaneComponent;
    let dockServiceMock: IMock<PlaybackQueueDockService>;

    beforeEach(() => {
        appearanceServiceMock = Mock.ofType<AppearanceServiceBase>();
        settingsMock = Mock.ofType<SettingsBase>();
        navigationServiceMock = Mock.ofType<NavigationServiceBase>();
        dialogServiceMock = Mock.ofType<DialogServiceBase>();
        dockServiceMock = Mock.ofType<PlaybackQueueDockService>();
        component = new CollectionPlaybackPaneComponent(
            appearanceServiceMock.object,
            settingsMock.object,
            navigationServiceMock.object,
            dialogServiceMock.object,
            dockServiceMock.object,
        );
    });

    describe('constructor', () => {
        it('should create', () => {
            // Arrange

            // Act

            // Assert
            expect(component).toBeDefined();
        });

        it('should define appearanceService', () => {
            // Arrange

            // Act

            // Assert
            expect(component.appearanceService).toBeDefined();
        });

        it('should define settings', () => {
            // Arrange

            // Act

            // Assert
            expect(component.settings).toBeDefined();
        });
    });

    describe('showPlaybackQueue', () => {
        it('should request to show the playback queue', () => {
            dockServiceMock.setup((x) => x.isPinned).returns(() => false);
            // Arrange

            // Act
            component.showPlaybackQueue();

            // Assert
            navigationServiceMock.verify((x) => x.showPlaybackQueue(), Times.exactly(1));
        });

        it('should toggle the docked queue instead of the drawer when the queue is pinned', () => {
            // Arrange
            dockServiceMock.setup((x) => x.isPinned).returns(() => true);

            // Act
            component.showPlaybackQueue();

            // Assert
            dockServiceMock.verify((x) => x.toggleQueue(), Times.exactly(1));
            navigationServiceMock.verify((x) => x.showPlaybackQueue(), Times.never());
        });
    });

    describe('showNowPlaying', () => {
        it('should request to show now playing', async () => {
            // Arrange

            // Act
            await component.showNowPlayingAsync();

            // Assert
            navigationServiceMock.verify((x) => x.navigateToNowPlayingAsync(), Times.exactly(1));
        });
    });

    describe('showEqualizerAsync', () => {
        it('should request to show the equalizer dialog', async () => {
            // Arrange

            // Act
            await component.showEqualizerAsync();

            // Assert
            dialogServiceMock.verify((x) => x.showEqualizerDialogAsync(), Times.exactly(1));
        });
    });
});
