import { PlaybackCoordinator } from '../../../services/playback/playback-coordinator';
import { IMock, It, Mock, Times } from 'typemoq';
import { CollectionComponent } from './collection.component';
import { AppearanceServiceBase } from '../../../services/appearance/appearance.service.base';
import { SettingsBase } from '../../../common/settings/settings.base';
import { AudioVisualizer } from '../../../services/playback/audio-visualizer';
import { AudioVisualizerServiceBase } from '../../../services/audio-visualizer/audio-visualizer.service.base';
import { DocumentProxy } from '../../../common/io/document-proxy';
import { CollectionNavigationService } from '../../../services/collection-navigation/collection-navigation.service';
import { PlaybackService } from '../../../services/playback/playback.service';
import { SemanticZoomServiceBase } from '../../../services/semantic-zoom/semantic-zoom.service.base';

describe('CollectionComponent', () => {
    let appearanceServiceMock: IMock<AppearanceServiceBase>;
    let collectionNavigationServiceMock: IMock<CollectionNavigationService>;
    let settingsMock: IMock<SettingsBase>;
    let playbackServiceMock: IMock<PlaybackService>;
    let coordinatorMock: IMock<PlaybackCoordinator>;
    let semanticZoomServiceMock: IMock<SemanticZoomServiceBase>;
    let audioVisualizerMock: IMock<AudioVisualizer>;
    let audioVisualizerServiceMock: IMock<AudioVisualizerServiceBase>;
    let documentProxyMock: IMock<DocumentProxy>;

    const collectionNavigationServiceStub: any = { page: 0 };

    function createComponent(): CollectionComponent {
        return new CollectionComponent(
            appearanceServiceMock.object,
            collectionNavigationServiceMock.object,
            settingsMock.object,
            coordinatorMock.object,
            semanticZoomServiceMock.object,
            audioVisualizerServiceMock.object,
            audioVisualizerMock.object,
            documentProxyMock.object,
        );
    }

    function createComponentUsingStub(): CollectionComponent {
        return new CollectionComponent(
            appearanceServiceMock.object,
            collectionNavigationServiceStub,
            settingsMock.object,
            coordinatorMock.object,
            semanticZoomServiceMock.object,
            audioVisualizerServiceMock.object,
            audioVisualizerMock.object,
            documentProxyMock.object,
        );
    }

    beforeEach(() => {
        appearanceServiceMock = Mock.ofType<AppearanceServiceBase>();
        collectionNavigationServiceMock = Mock.ofType<CollectionNavigationService>();
        settingsMock = Mock.ofType<SettingsBase>();
        playbackServiceMock = Mock.ofType<PlaybackService>();
        coordinatorMock = Mock.ofType<PlaybackCoordinator>();
        semanticZoomServiceMock = Mock.ofType<SemanticZoomServiceBase>();
        audioVisualizerMock = Mock.ofType<AudioVisualizer>();
        audioVisualizerServiceMock = Mock.ofType<AudioVisualizerServiceBase>();
        documentProxyMock = Mock.ofType<DocumentProxy>();
    });

    describe('constructor', () => {
        it('should create', () => {
            // Arrange

            // Act
            const component: CollectionComponent = createComponent();

            // Assert
            expect(component).toBeDefined();
        });

        it('should define appearanceService', () => {
            // Arrange

            // Act
            const component: CollectionComponent = createComponent();

            // Assert
            expect(component.appearanceService).toBeDefined();
        });

        it('should define settings', () => {
            // Arrange

            // Act
            const component: CollectionComponent = createComponent();

            // Assert
            expect(component.settings).toBeDefined();
        });

        it('should set page', () => {
            // Arrange
            collectionNavigationServiceMock.setup((x) => x.page).returns(() => 3);

            // Act
            const component: CollectionComponent = createComponent();

            // Assert
            expect(component.page).toEqual(3);
        });
    });

    describe('ngAfterViewInit', () => {
        it('should set the audio visualizer', () => {
            // Arrange
            const canvasMock: IMock<HTMLCanvasElement> = Mock.ofType<HTMLCanvasElement>();
            documentProxyMock.setup((x) => x.getCanvasById('collectionAudioVisualizer')).returns(() => canvasMock.object);
            const component: CollectionComponent = createComponent();

            // Act
            jest.useFakeTimers();
            component.ngAfterViewInit();
            jest.runAllTimers();

            // Assert
            audioVisualizerMock.verify((x) => x.connectCanvas(canvasMock.object), Times.once());
        });
    });

    describe('handleKeyboardEvent', () => {
        it('should toggle playback when space is pressed outside of an input element', () => {
            // Arrange
            const keyboardEventMock: IMock<KeyboardEvent> = Mock.ofType<KeyboardEvent>();
            keyboardEventMock.setup((x) => x.type).returns(() => 'keyup');
            keyboardEventMock.setup((x) => x.target).returns(() => document.createElement('div'));
            keyboardEventMock.setup((x) => x.key).returns(() => ' ');
            const component: CollectionComponent = createComponent();

            // Act
            component.handleKeyboardEvent(keyboardEventMock.object);

            // Assert
            coordinatorMock.verify((x) => x.togglePlaybackAsync(), Times.once());
        });

        it('should not toggle playback when space is pressed inside an input element', () => {
            // Arrange
            const keyboardEventMock: IMock<KeyboardEvent> = Mock.ofType<KeyboardEvent>();
            keyboardEventMock.setup((x) => x.type).returns(() => 'keyup');
            keyboardEventMock.setup((x) => x.target).returns(() => document.createElement('input'));
            keyboardEventMock.setup((x) => x.key).returns(() => ' ');
            const component: CollectionComponent = createComponent();

            // Act
            component.handleKeyboardEvent(keyboardEventMock.object);

            // Assert
            coordinatorMock.verify((x) => x.togglePlaybackAsync(), Times.never());
        });

        it('should not toggle playback when another key then space is pressed', () => {
            // Arrange
            const keyboardEventMock: IMock<KeyboardEvent> = Mock.ofType<KeyboardEvent>();
            keyboardEventMock.setup((x) => x.type).returns(() => 'keyup');
            keyboardEventMock.setup((x) => x.target).returns(() => document.createElement('div'));
            keyboardEventMock.setup((x) => x.key).returns(() => 'a');
            const component: CollectionComponent = createComponent();

            // Act
            component.handleKeyboardEvent(keyboardEventMock.object);

            // Assert
            coordinatorMock.verify((x) => x.togglePlaybackAsync(), Times.never());
        });

        it('should request semantic zoom when a letter is pressed on artists page', () => {
            // Arrange
            collectionNavigationServiceMock.setup((x) => x.page).returns(() => 0);
            const keyboardEventMock: IMock<KeyboardEvent> = Mock.ofType<KeyboardEvent>();
            keyboardEventMock.setup((x) => x.type).returns(() => 'keyup');
            keyboardEventMock.setup((x) => x.target).returns(() => document.createElement('div'));
            keyboardEventMock.setup((x) => x.key).returns(() => 'A');
            keyboardEventMock.setup((x) => x.ctrlKey).returns(() => false);
            keyboardEventMock.setup((x) => x.metaKey).returns(() => false);
            keyboardEventMock.setup((x) => x.altKey).returns(() => false);
            const component: CollectionComponent = createComponent();

            // Act
            component.handleKeyboardEvent(keyboardEventMock.object);

            // Assert
            semanticZoomServiceMock.verify((x) => x.requestZoomIn('a'), Times.once());
        });

        it.each([
            ['\u00c7', '\u00e7'],
            ['\u011f', '\u011f'],
            ['\u0130', 'i\u0307'],
            ['\u0131', 'i'],
            ['\u00d6', '\u00f6'],
            ['\u015f', '\u015f'],
            ['\u00dc', '\u00fc'],
        ])('should request the Turkish header for key %s', (key, header) => {
            collectionNavigationServiceMock.setup((value) => value.page).returns(() => 1);
            const component = createComponent();
            const event = new KeyboardEvent('keyup', { key });
            component.handleKeyboardEvent(event);
            semanticZoomServiceMock.verify((value) => value.requestZoomIn(header), Times.once());
        });

        it('should request semantic zoom when a letter is pressed on genres page', () => {
            // Arrange
            collectionNavigationServiceMock.setup((x) => x.page).returns(() => 1);
            const keyboardEventMock: IMock<KeyboardEvent> = Mock.ofType<KeyboardEvent>();
            keyboardEventMock.setup((x) => x.type).returns(() => 'keyup');
            keyboardEventMock.setup((x) => x.target).returns(() => document.createElement('div'));
            keyboardEventMock.setup((x) => x.key).returns(() => 'g');
            keyboardEventMock.setup((x) => x.ctrlKey).returns(() => false);
            keyboardEventMock.setup((x) => x.metaKey).returns(() => false);
            keyboardEventMock.setup((x) => x.altKey).returns(() => false);
            const component: CollectionComponent = createComponent();

            // Act
            component.handleKeyboardEvent(keyboardEventMock.object);

            // Assert
            semanticZoomServiceMock.verify((x) => x.requestZoomIn('g'), Times.once());
        });

        it('should not request semantic zoom on pages other than artists and genres', () => {
            // Arrange
            collectionNavigationServiceMock.setup((x) => x.page).returns(() => 2);
            const keyboardEventMock: IMock<KeyboardEvent> = Mock.ofType<KeyboardEvent>();
            keyboardEventMock.setup((x) => x.type).returns(() => 'keyup');
            keyboardEventMock.setup((x) => x.target).returns(() => document.createElement('div'));
            keyboardEventMock.setup((x) => x.key).returns(() => 'a');
            keyboardEventMock.setup((x) => x.ctrlKey).returns(() => false);
            keyboardEventMock.setup((x) => x.metaKey).returns(() => false);
            keyboardEventMock.setup((x) => x.altKey).returns(() => false);
            const component: CollectionComponent = createComponent();

            // Act
            component.handleKeyboardEvent(keyboardEventMock.object);

            // Assert
            semanticZoomServiceMock.verify((x) => x.requestZoomIn(It.isAnyString()), Times.never());
        });

        it('should not request semantic zoom when key is not a letter', () => {
            // Arrange
            collectionNavigationServiceMock.setup((x) => x.page).returns(() => 0);
            const keyboardEventMock: IMock<KeyboardEvent> = Mock.ofType<KeyboardEvent>();
            keyboardEventMock.setup((x) => x.type).returns(() => 'keyup');
            keyboardEventMock.setup((x) => x.target).returns(() => document.createElement('div'));
            keyboardEventMock.setup((x) => x.key).returns(() => '1');
            keyboardEventMock.setup((x) => x.ctrlKey).returns(() => false);
            keyboardEventMock.setup((x) => x.metaKey).returns(() => false);
            keyboardEventMock.setup((x) => x.altKey).returns(() => false);
            const component: CollectionComponent = createComponent();

            // Act
            component.handleKeyboardEvent(keyboardEventMock.object);

            // Assert
            semanticZoomServiceMock.verify((x) => x.requestZoomIn(It.isAnyString()), Times.never());
        });

        it('should not request semantic zoom when modifier keys are pressed', () => {
            // Arrange
            collectionNavigationServiceMock.setup((x) => x.page).returns(() => 0);
            const keyboardEventMock: IMock<KeyboardEvent> = Mock.ofType<KeyboardEvent>();
            keyboardEventMock.setup((x) => x.type).returns(() => 'keyup');
            keyboardEventMock.setup((x) => x.target).returns(() => document.createElement('div'));
            keyboardEventMock.setup((x) => x.key).returns(() => 'a');
            keyboardEventMock.setup((x) => x.ctrlKey).returns(() => true);
            keyboardEventMock.setup((x) => x.metaKey).returns(() => false);
            keyboardEventMock.setup((x) => x.altKey).returns(() => false);
            const component: CollectionComponent = createComponent();

            // Act
            component.handleKeyboardEvent(keyboardEventMock.object);

            // Assert
            semanticZoomServiceMock.verify((x) => x.requestZoomIn(It.isAnyString()), Times.never());
        });

        it('should not request semantic zoom when key is pressed inside textarea', () => {
            // Arrange
            collectionNavigationServiceMock.setup((x) => x.page).returns(() => 0);
            const keyboardEventMock: IMock<KeyboardEvent> = Mock.ofType<KeyboardEvent>();
            keyboardEventMock.setup((x) => x.type).returns(() => 'keyup');
            keyboardEventMock.setup((x) => x.target).returns(() => document.createElement('textarea'));
            keyboardEventMock.setup((x) => x.key).returns(() => 'a');
            keyboardEventMock.setup((x) => x.ctrlKey).returns(() => false);
            keyboardEventMock.setup((x) => x.metaKey).returns(() => false);
            keyboardEventMock.setup((x) => x.altKey).returns(() => false);
            const component: CollectionComponent = createComponent();

            // Act
            component.handleKeyboardEvent(keyboardEventMock.object);

            // Assert
            semanticZoomServiceMock.verify((x) => x.requestZoomIn(It.isAnyString()), Times.never());
        });
    });

    describe('setPage', () => {
        it('should set previousPage to page before changing page', () => {
            // Arrange
            const component: CollectionComponent = createComponent();
            component.previousPage = 1;
            component.page = 3;

            // Act
            component.setPage(2);

            // Assert
            expect(component.previousPage).toEqual(3);
        });

        it('should set page to the given page', () => {
            // Arrange
            const component: CollectionComponent = createComponent();
            component.page = 3;

            // Act
            component.setPage(2);

            // Assert
            expect(component.page).toEqual(2);
        });

        it('should set collectionNavigationService.page to the given page', () => {
            // Arrange
            const component: CollectionComponent = createComponentUsingStub();
            collectionNavigationServiceStub.page = 3;

            // Act
            component.setPage(2);

            // Assert
            expect(collectionNavigationServiceStub.page).toEqual(2);
        });
    });
});
