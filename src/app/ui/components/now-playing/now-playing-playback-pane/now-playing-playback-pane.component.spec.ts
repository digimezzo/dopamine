import { PlaybackQueueDockService } from '../../../../services/playback-queue-dock/playback-queue-dock.service';
import { IMock, Mock, Times } from 'typemoq';
import { NowPlayingPlaybackPaneComponent } from './now-playing-playback-pane.component';
import { NowPlayingNavigationServiceBase } from '../../../../services/now-playing-navigation/now-playing-navigation.service.base';
import { NavigationServiceBase } from '../../../../services/navigation/navigation.service.base';
import { NowPlayingPage } from '../../../../services/now-playing-navigation/now-playing-page';

describe('NowPlayingPlaybackPaneComponent', () => {
    let navigationServiceMock: IMock<NavigationServiceBase>;
    let nowPlayingNavigationServiceMock: IMock<NowPlayingNavigationServiceBase>;
    let dockServiceMock: IMock<PlaybackQueueDockService>;

    beforeEach(() => {
        dockServiceMock = Mock.ofType<PlaybackQueueDockService>();
        dockServiceMock.setup((x) => x.isPinned).returns(() => false);
        navigationServiceMock = Mock.ofType<NavigationServiceBase>();
        nowPlayingNavigationServiceMock = Mock.ofType<NowPlayingNavigationServiceBase>();
    });

    function createComponent(): NowPlayingPlaybackPaneComponent {
        return new NowPlayingPlaybackPaneComponent(
            navigationServiceMock.object,
            nowPlayingNavigationServiceMock.object,
            dockServiceMock.object,
        );
    }

    describe('constructor', () => {
        it('should create', () => {
            // Arrange, Act
            const component: NowPlayingPlaybackPaneComponent = createComponent();

            // Assert
            expect(component).toBeDefined();
        });
    });

    describe('currentNowPlayingPage', () => {
        it('should return the current now playing page', () => {
            // Arrange
            const component: NowPlayingPlaybackPaneComponent = createComponent();
            nowPlayingNavigationServiceMock.setup((x) => x.currentNowPlayingPage).returns(() => NowPlayingPage.lyrics);

            // Act, Assert
            expect(component.currentNowPlayingPage).toEqual(NowPlayingPage.lyrics);
        });
    });

    describe('showPlaybackQueue', () => {
        it('should request to show the playback queue', () => {
            // Arrange
            const component: NowPlayingPlaybackPaneComponent = createComponent();

            // Act
            component.showPlaybackQueue();

            // Assert
            navigationServiceMock.verify((x) => x.showPlaybackQueue(), Times.exactly(1));
        });
    });

    describe('showPlaybackQueue when the queue is pinned', () => {
        it('should toggle the pinned queue instead of showing the drawer', () => {
            // Arrange
            dockServiceMock.reset();
            dockServiceMock.setup((x) => x.isPinned).returns(() => true);
            const component: NowPlayingPlaybackPaneComponent = createComponent();

            // Act
            component.showPlaybackQueue();

            // Assert
            dockServiceMock.verify((x) => x.toggleQueue(), Times.once());
            navigationServiceMock.verify((x) => x.showPlaybackQueue(), Times.never());
        });
    });

    describe('navigateToShowcase', () => {
        it('should request to navigate to showcase', () => {
            // Arrange
            const component: NowPlayingPlaybackPaneComponent = createComponent();

            // Act
            component.navigateToShowcase();

            // Assert
            nowPlayingNavigationServiceMock.verify((x) => x.navigate(NowPlayingPage.showcase), Times.once());
        });
    });

    describe('navigateToArtistInformation', () => {
        it('should request to navigate to artist information', () => {
            // Arrange
            const component: NowPlayingPlaybackPaneComponent = createComponent();

            // Act
            component.navigateToArtistInformation();

            // Assert
            nowPlayingNavigationServiceMock.verify((x) => x.navigate(NowPlayingPage.artistInformation), Times.once());
        });
    });

    describe('navigateToLyrics', () => {
        it('should request to navigate to lyrics', () => {
            // Arrange
            const component: NowPlayingPlaybackPaneComponent = createComponent();

            // Act
            component.navigateToLyrics();

            // Assert
            nowPlayingNavigationServiceMock.verify((x) => x.navigate(NowPlayingPage.lyrics), Times.once());
        });
    });
});
