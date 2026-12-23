import { IMock, Mock } from 'typemoq';
import { PlaybackIndicatorComponent } from './playback-indicator.component';
import { AppearanceServiceBase } from '../../../services/appearance/appearance.service.base';
import { PlaybackService } from '../../../services/playback/playback.service';

describe('PlaybackControlsComponent', () => {
    let appearanceServiceMock: IMock<AppearanceServiceBase>;
    let playbackServiceMock: IMock<PlaybackService>;
    let component: PlaybackIndicatorComponent;

    beforeEach(() => {
        appearanceServiceMock = Mock.ofType<AppearanceServiceBase>();
        playbackServiceMock = Mock.ofType<PlaybackService>();
        component = new PlaybackIndicatorComponent(appearanceServiceMock.object, playbackServiceMock.object);
    });

    describe('constructor', () => {
        it('should create', () => {
            // Arrange

            // Act

            // Assert
            expect(component).toBeDefined();
        });

        it('should declare isSelected', () => {
            // Arrange

            // Act

            // Assert
            expect(component.isSelected).toBeUndefined();
        });

        it('should define appearanceService', () => {
            // Arrange

            // Act

            // Assert
            expect(component.appearanceService).toBeDefined();
        });
    });

    describe('isPaused', () => {
        it('should return false while playing', () => {
            // Arrange
            playbackServiceMock.setup((x) => x.canPause).returns(() => true);

            // Act, Assert
            expect(component.isPaused).toBeFalsy();
        });

        it('should return true while paused', () => {
            // Arrange
            playbackServiceMock.setup((x) => x.canPause).returns(() => false);

            // Act, Assert
            expect(component.isPaused).toBeTruthy();
        });
    });
});
