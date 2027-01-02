import { PlaybackCoordinator } from './services/playback/playback-coordinator';
import { RouterOutlet } from '@angular/router';
import { CollectionComponent } from './ui/components/collection/collection.component';
import { TrackModel } from './services/track/track-model';
import { PlaybackQueueComponent } from './ui/components/playback-queue/playback-queue.component';
import { MatDialog } from '@angular/material/dialog';
import { MatDrawer } from '@angular/material/sidenav';
import { Observable, Subject } from 'rxjs';
import { IMock, It, Mock, Times } from 'typemoq';
import { AppComponent } from './app.component';
import { Logger } from './common/logger';
import { IntegrationTestRunner } from './testing/integration-test-runner';
import { EventListenerServiceBase } from './services/event-listener/event-listener.service.base';
import { MediaSessionService } from './services/media-session/media-session.service';
import { TrayServiceBase } from './services/tray/tray.service.base';
import { ScrobblingService } from './services/scrobbling/scrobbling.service';
import { DiscordService } from './services/discord/discord.service';
import { DockService } from './services/dock/dock.service';
import { TranslatorServiceBase } from './services/translator/translator.service.base';
import { AppearanceServiceBase } from './services/appearance/appearance.service.base';
import { NavigationServiceBase } from './services/navigation/navigation.service.base';
import { AddToPlaylistMenu } from './ui/components/add-to-playlist-menu';
import { DesktopBase } from './common/io/desktop.base';
import { FileAccessBase } from './common/io/file-access.base';
import { AudioVisualizer } from './services/playback/audio-visualizer';
import { LifetimeService } from './services/lifetime/lifetime.service';
import { DatabaseMigratorBase } from './data/database-migrator.base';
import { RatingBackupService } from './services/rating-backup/rating-backup.service';
import { TrackRepositoryBase } from './data/repositories/track-repository.base';
import { IndexingService } from './services/indexing/indexing.service';
import { FolderServiceBase } from './services/folder/folder.service.base';
import { Track } from './data/entities/track';
import { SettingsMock } from './testing/settings-mock';
import { PlaybackService } from './services/playback/playback.service';

describe('AppComponent', () => {
    let databaseMigratorMock: IMock<DatabaseMigratorBase>;
    let navigationServiceMock: IMock<NavigationServiceBase>;
    let appearanceServiceMock: IMock<AppearanceServiceBase>;
    let translatorServiceMock: IMock<TranslatorServiceBase>;
    let discordServiceMock: IMock<DiscordService>;
    let dockServiceMock: IMock<DockService>;
    let scrobblingServiceMock: IMock<ScrobblingService>;
    let trayServiceMock: IMock<TrayServiceBase>;
    let mediaSessionServiceMock: IMock<MediaSessionService>;
    let eventListenerServiceMock: IMock<EventListenerServiceBase>;
    let lifetimeServiceMock: IMock<LifetimeService>;
    let audioVisualizerMock: IMock<AudioVisualizer>;

    let addToPlaylistMenuMock: IMock<AddToPlaylistMenu>;
    let desktopMock: IMock<DesktopBase>;
    let fileAccessMock: IMock<FileAccessBase>;
    let loggerMock: IMock<Logger>;
    let dialogMock: IMock<MatDialog>;
    let matDrawerMock: IMock<MatDrawer>;

    let integrationTestRunnerMock: IMock<IntegrationTestRunner>;
    let ratingBackupServiceMock: IMock<RatingBackupService>;
    let trackRepositoryMock: IMock<TrackRepositoryBase>;
    let indexingServiceMock: IMock<IndexingService>;
    let folderServiceMock: IMock<FolderServiceBase>;
    let coordinatorMock: IMock<PlaybackCoordinator>;
    let playbackServiceMock: IMock<PlaybackService>;
    let settings: SettingsMock;

    let showNowPlayingRequestedMock: Subject<void>;
    let showNowPlayingRequestedMock$: Observable<void>;
    let indexingFinishedMock: Subject<void>;
    let indexingFinishedMock$: Observable<void>;
    let foldersChangedMock: Subject<void>;
    let foldersChangedMock$: Observable<void>;

    function createComponent(playback: PlaybackService = playbackServiceMock.object): AppComponent {
        return new AppComponent(
            databaseMigratorMock.object,
            navigationServiceMock.object,
            appearanceServiceMock.object,
            translatorServiceMock.object,
            discordServiceMock.object,
            dockServiceMock.object,
            scrobblingServiceMock.object,
            trayServiceMock.object,
            mediaSessionServiceMock.object,
            eventListenerServiceMock.object,
            lifetimeServiceMock.object,
            addToPlaylistMenuMock.object,
            desktopMock.object,
            loggerMock.object,
            audioVisualizerMock.object,
            integrationTestRunnerMock.object,
            ratingBackupServiceMock.object,
            trackRepositoryMock.object,
            indexingServiceMock.object,
            folderServiceMock.object,
            fileAccessMock.object,
            settings,
            playback,
            dialogMock.object,
            coordinatorMock.object,
        );
    }

    beforeEach(() => {
        databaseMigratorMock = Mock.ofType<DatabaseMigratorBase>();
        navigationServiceMock = Mock.ofType<NavigationServiceBase>();
        appearanceServiceMock = Mock.ofType<AppearanceServiceBase>();
        translatorServiceMock = Mock.ofType<TranslatorServiceBase>();
        discordServiceMock = Mock.ofType<DiscordService>();
        dockServiceMock = Mock.ofType<DockService>();
        scrobblingServiceMock = Mock.ofType<ScrobblingService>();
        trayServiceMock = Mock.ofType<TrayServiceBase>();
        mediaSessionServiceMock = Mock.ofType<MediaSessionService>();
        eventListenerServiceMock = Mock.ofType<EventListenerServiceBase>();
        lifetimeServiceMock = Mock.ofType<LifetimeService>();
        addToPlaylistMenuMock = Mock.ofType<AddToPlaylistMenu>();
        desktopMock = Mock.ofType<DesktopBase>();
        fileAccessMock = Mock.ofType<FileAccessBase>();
        loggerMock = Mock.ofType<Logger>();
        dialogMock = Mock.ofType<MatDialog>();
        matDrawerMock = Mock.ofType<MatDrawer>();
        integrationTestRunnerMock = Mock.ofType<IntegrationTestRunner>();
        audioVisualizerMock = Mock.ofType<AudioVisualizer>();
        ratingBackupServiceMock = Mock.ofType<RatingBackupService>();
        trackRepositoryMock = Mock.ofType<TrackRepositoryBase>();
        indexingServiceMock = Mock.ofType<IndexingService>();
        folderServiceMock = Mock.ofType<FolderServiceBase>();
        coordinatorMock = Mock.ofType<PlaybackCoordinator>();
        coordinatorMock.setup((x) => x.playPreviousAsync()).returns(async () => {});
        coordinatorMock.setup((x) => x.playNextAsync()).returns(async () => {});
        playbackServiceMock = Mock.ofType<PlaybackService>();
        playbackServiceMock.setup((x) => x.isPlaying).returns(() => false);
        playbackServiceMock.setup((x) => x.skipBySecondsAsync(It.isAny())).returns(() => Promise.resolve());
        settings = new SettingsMock();

        ratingBackupServiceMock.setup((x) => x.createInitialBackupFromTracksAsync(It.isAny())).returns(async () => {});
        ratingBackupServiceMock.setup((x) => x.tryAutoRestoreOnStartupAsync(It.isAny())).returns(async () => 0);
        matDrawerMock.setup((x) => x.toggle()).returns(async () => 'open');
        ratingBackupServiceMock.setup((x) => x.syncBackupFromTracksAsync(It.isAny())).returns(async () => {});

        showNowPlayingRequestedMock = new Subject();
        showNowPlayingRequestedMock$ = showNowPlayingRequestedMock.asObservable();
        indexingFinishedMock = new Subject();
        indexingFinishedMock$ = indexingFinishedMock.asObservable();
        foldersChangedMock = new Subject();
        foldersChangedMock$ = foldersChangedMock.asObservable();

        navigationServiceMock.setup((x) => x.showPlaybackQueueRequested$).returns(() => showNowPlayingRequestedMock$);
        indexingServiceMock.setup((x) => x.indexingFinished$).returns(() => indexingFinishedMock$);
        folderServiceMock.setup((x) => x.foldersChanged$).returns(() => foldersChangedMock$);
        trackRepositoryMock.setup((x) => x.getVisibleTracks()).returns(() => []);
    });

    describe('constructor', () => {
        it('should create', () => {
            // Arrange

            // Act
            const app: AppComponent = createComponent();

            // Assert
            expect(app).toBeDefined();
        });

        it('should declare but not define drawer', () => {
            // Arrange

            // Act
            const app: AppComponent = createComponent();

            // Assert
            expect(app.playbackQueueDrawer).toBeUndefined();
        });

        it('should define LifetimeService', async () => {
            // Arrange
            const app: AppComponent = createComponent();

            // Act
            await app.ngOnInit();

            // Assert
            expect(app.lifetimeService).toBeDefined();
        });
    });

    describe('ngOnInit', () => {
        it('should initialize playlist context menu', async () => {
            // Arrange
            const app: AppComponent = createComponent();

            // Act
            await app.ngOnInit();

            // Assert
            addToPlaylistMenuMock.verify((x) => x.initializeAsync(), Times.once());
        });

        it('should apply appearance', async () => {
            // Arrange
            const app: AppComponent = createComponent();

            // Act
            await app.ngOnInit();

            // Assert
            appearanceServiceMock.verify((x) => x.applyAppearanceAsync(), Times.once());
        });

        it('should apply language', async () => {
            // Arrange
            const app: AppComponent = createComponent();

            // Act
            await app.ngOnInit();

            // Assert
            translatorServiceMock.verify((x) => x.applyLanguage(), Times.once());
        });

        it('should update tray context menu', async () => {
            // Arrange
            const app: AppComponent = createComponent();

            // Act
            await app.ngOnInit();

            // Assert
            trayServiceMock.verify((x) => x.updateTrayContextMenu(), Times.once());
        });

        it('should navigate to loading', async () => {
            // Arrange
            const app: AppComponent = createComponent();

            // Act
            await app.ngOnInit();

            // Assert
            navigationServiceMock.verify((x) => x.navigateToLoadingAsync(), Times.once());
        });

        it('should perform database migrations', async () => {
            // Arrange
            const component: AppComponent = createComponent();

            // Act
            await component.ngOnInit();

            // Assert
            databaseMigratorMock.verify((x) => x.migrate(), Times.exactly(1));
        });

        it('should retry ratings backup and restore when collection folders change', async () => {
            // Arrange
            const component: AppComponent = createComponent();

            // Act
            await component.ngOnInit();
            foldersChangedMock.next();

            // Assert
            ratingBackupServiceMock.verify((x) => x.resetAutoRestoreGuardAsync(), Times.once());
        });

        it('should initialize Discord', async () => {
            // Arrange
            const app: AppComponent = createComponent();

            // Act
            await app.ngOnInit();

            // Assert
            discordServiceMock.verify((x) => x.initialize(), Times.once());
        });

        it('should toggle the drawer on showNowPlayingRequested when it is not undefined', async () => {
            // Arrange
            const app: AppComponent = createComponent();
            app.playbackQueueDrawer = matDrawerMock.object;

            // Act
            await app.ngOnInit();
            showNowPlayingRequestedMock.next();

            // Assert
            matDrawerMock.verify((x) => x.toggle(), Times.exactly(1));
        });

        it('should initialize MediaSessionService', async () => {
            // Arrange
            const app: AppComponent = createComponent();

            // Act
            await app.ngOnInit();

            // Assert
            mediaSessionServiceMock.verify((x) => x.initialize(), Times.once());
        });

        it('should initialize ScrobblingService', async () => {
            // Arrange
            const app: AppComponent = createComponent();

            // Act
            await app.ngOnInit();

            // Assert
            scrobblingServiceMock.verify((x) => x.initialize(), Times.once());
        });

        it('should initialize LifetimeService', async () => {
            // Arrange
            const app: AppComponent = createComponent();

            // Act
            await app.ngOnInit();

            // Assert
            lifetimeServiceMock.verify((x) => x.initialize(), Times.once());
        });

        it('should connect audio visualizer audio element', async () => {
            // Arrange
            const app: AppComponent = createComponent();

            // Act
            await app.ngOnInit();

            // Assert
            audioVisualizerMock.verify((x) => x.initialize(), Times.once());
        });

        it('should retry ratings restore after indexing is finished', async () => {
            // Arrange
            const app: AppComponent = createComponent();
            trackRepositoryMock.setup((x) => x.getVisibleTracks()).returns(() => [new Track('/library/song.mp3')]);

            // Act
            await app.ngOnInit();
            indexingFinishedMock.next();
            await new Promise((resolve) => setTimeout(resolve, 0));

            // Assert
            trackRepositoryMock.verify((x) => x.getVisibleTracks(), Times.exactly(1));
        });
    });

    describe('handleKeyboardEvent', () => {
        it('handles Ctrl+Space on a focused control once even when Ctrl is released first', () => {
            const app = createComponent();
            const button = document.createElement('button');
            button.addEventListener('keydown', (event) => app.handleKeyboardEvent(event));
            for (const repeat of [false, true]) {
                const event = new KeyboardEvent('keydown', { code: 'Space', key: 'Unidentified', ctrlKey: true, repeat, cancelable: true });
                button.dispatchEvent(event);
                expect(event.defaultPrevented).toBe(true);
            }
            button.dispatchEvent(new KeyboardEvent('keyup', { key: 'Control' }));
            button.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', code: 'Space' }));
            coordinatorMock.verify((service) => service.togglePlaybackAsync(), Times.once());
        });

        it('plays on plain Space in the collection and leaves Shift+Space and typing alone', () => {
            const app = createComponent();
            const collection = document.createElement('app-collection');
            document.body.append(collection);
            try {
                app.handleKeyboardEvent(new KeyboardEvent('keydown', { key: ' ', shiftKey: true }));
                const input = document.createElement('input');
                input.addEventListener('keydown', (event) => app.handleKeyboardEvent(event));
                const typing = new KeyboardEvent('keydown', { key: ' ', cancelable: true });
                input.dispatchEvent(typing);
                expect(typing.defaultPrevented).toBe(false);
                coordinatorMock.verify((service) => service.togglePlaybackAsync(), Times.never());
                app.handleKeyboardEvent(new KeyboardEvent('keydown', { key: ' ' }));
                coordinatorMock.verify((service) => service.togglePlaybackAsync(), Times.once());
            } finally {
                collection.remove();
            }
        });

        it('supports Command on macOS and leaves the Windows key alone', () => {
            const platform = jest.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');
            const playback = { volume: 0.5, toggleMute: jest.fn() };
            const app = createComponent(playback as unknown as PlaybackService);
            const press = (key: string, shiftKey = false): void => {
                app.handleKeyboardEvent(new KeyboardEvent('keydown', { key, metaKey: true, shiftKey }));
            };
            try {
                press('m');
                press('ArrowUp', true);
                press(' ');
                expect(playback.volume).toBe(0.55);
                coordinatorMock.verify((service) => service.togglePlaybackAsync(), Times.once());
                platform.mockReturnValue('Win32');
                press('m');
                expect(playback.toggleMute).toHaveBeenCalledTimes(1);
            } finally {
                platform.mockRestore();
            }
        });

        it('toggles mute once and changes volume by five percentage points', () => {
            const playback = { volume: 0.5, toggleMute: jest.fn() };
            const app = createComponent(playback as unknown as PlaybackService);
            for (const repeat of [false, true]) {
                app.handleKeyboardEvent(new KeyboardEvent('keydown', { key: 'm', ctrlKey: true, repeat }));
            }
            expect(playback.toggleMute).toHaveBeenCalledTimes(1);
            app.handleKeyboardEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', ctrlKey: true, shiftKey: true }));
            expect(playback.volume).toBe(0.55);
            app.handleKeyboardEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', ctrlKey: true, shiftKey: true }));
            expect(playback.volume).toBe(0.5);
        });

        it('opens and focuses the queue on Ctrl+Q and closes it on the next press', async () => {
            const app = createComponent();
            const focusPlayingTrack = jest.fn();
            app.queue = { focusPlayingTrack } as unknown as PlaybackQueueComponent;
            app.playbackQueueDrawer = matDrawerMock.object;
            let opened = false;
            matDrawerMock.setup((drawer) => drawer.opened).returns(() => opened);
            matDrawerMock.setup((drawer) => drawer.open()).returns(async () => {
                opened = true;
                return 'open';
            });
            matDrawerMock.setup((drawer) => drawer.close()).returns(async () => {
                opened = false;
                return 'close';
            });
            const press = (): void => app.handleKeyboardEvent(new KeyboardEvent('keydown', { key: 'q', ctrlKey: true }));
            press();
            await Promise.resolve();
            expect(opened).toBe(true);
            expect(focusPlayingTrack).toHaveBeenCalledTimes(1);
            press();
            await Promise.resolve();
            expect(opened).toBe(false);
            expect(focusPlayingTrack).toHaveBeenCalledTimes(1);
        });

        it('jumps to the current song in the collection on Ctrl+J', () => {
            const app = createComponent({ currentTrack: {} as TrackModel } as PlaybackService);
            settings.showTracksPage = true;
            const collection = Object.create(CollectionComponent.prototype) as CollectionComponent;
            collection.showPlayingTrack = jest.fn();
            app.outlet = { isActivated: true, component: collection } as unknown as RouterOutlet;
            app.handleKeyboardEvent(new KeyboardEvent('keydown', { key: 'j', ctrlKey: true }));
            expect(collection.showPlayingTrack).toHaveBeenCalledTimes(1);
        });

        it('opens shortcut help outside text fields only', () => {
            const app = createComponent();
            const input = document.createElement('input');
            input.addEventListener('keydown', (event) => app.handleKeyboardEvent(event));
            input.dispatchEvent(new KeyboardEvent('keydown', { key: '?', shiftKey: true }));
            dialogMock.verify((dialog) => dialog.open(It.isAny(), It.isAny()), Times.never());
            app.handleKeyboardEvent(new KeyboardEvent('keydown', { key: '?', shiftKey: true }));
            dialogMock.verify((dialog) => dialog.open(It.isAny(), It.isAny()), Times.once());
        });

        it('handles playback shortcuts once per press', () => {
            const app = createComponent();
            for (const key of ['l', 'r', ' ', 'ArrowLeft', 'ArrowRight']) {
                const shiftKey = key.startsWith('Arrow');
                for (const repeat of [false, true]) {
                    const event = new KeyboardEvent('keydown', { key, shiftKey, ctrlKey: !shiftKey, repeat, cancelable: true });
                    app.handleKeyboardEvent(event);
                    expect(event.defaultPrevented).toBe(true);
                }
            }
            playbackServiceMock.verify((service) => service.toggleRepeatOne(), Times.once());
            playbackServiceMock.verify((service) => service.toggleIsShuffled(), Times.once());
            coordinatorMock.verify((service) => service.togglePlaybackAsync(), Times.once());
            coordinatorMock.verify((service) => service.playPreviousAsync(), Times.once());
            coordinatorMock.verify((service) => service.playNextAsync(), Times.once());
        });

        it.each(['app-collection-playback-pane', 'app-now-playing-playback-pane'])('controls volume and playback on %s', (tag) => {
            const playback = { volume: 0.5 };
            const app = createComponent(playback as unknown as PlaybackService);
            const page = document.createElement(tag === 'app-collection-playback-pane' ? 'app-collection' : 'app-now-playing');
            const player = document.createElement(tag);
            page.append(player);
            document.body.append(page);
            page.addEventListener('keydown', (event) => app.handleKeyboardEvent(event));
            try {
                page.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', ctrlKey: true }));
                expect(document.activeElement).toBe(player);
                const press = (key: string): boolean => player.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
                expect(press('ArrowUp')).toBe(false);
                expect(playback.volume).toBe(0.55);
                expect(press('ArrowDown')).toBe(false);
                expect(playback.volume).toBe(0.5);
                expect(press(' ')).toBe(false);
                coordinatorMock.verify((service) => service.togglePlaybackAsync(), Times.once());
            } finally {
                page.remove();
            }
        });

        it('cycles visible headers and focuses the next collection pane and player', () => {
            const app = createComponent();
            const collection = document.createElement('app-collection');
            collection.innerHTML = `
                <app-sub-menu-item tabindex="0"><div class="sub-menu__selected-item"></div></app-sub-menu-item>
                <app-sub-menu-item tabindex="0"></app-sub-menu-item>
                <as-split-area><button>Artists</button></as-split-area>
                <as-split-area><button>Albums</button></as-split-area>
                <app-collection-playback-pane><button>Play</button></app-collection-playback-pane>
            `;
            document.body.append(collection);
            const rects = jest.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([new DOMRect()] as unknown as DOMRectList);
            try {
                const press = (key: string, shiftKey = false): void => {
                    app.handleKeyboardEvent(new KeyboardEvent('keydown', { key, ctrlKey: true, shiftKey }));
                };
                const buttons = collection.querySelectorAll('button');
                press('ArrowRight', true);
                expect(document.activeElement).toBe(collection.querySelectorAll('app-sub-menu-item')[1]);
                press('ArrowRight');
                expect(document.activeElement).toBe(buttons[0]);
                press('ArrowRight');
                expect(document.activeElement).toBe(buttons[1]);
                press('ArrowDown');
                expect(document.activeElement).toBe(collection.querySelector('app-collection-playback-pane'));
                press('ArrowUp');
                expect(document.activeElement).toBe(buttons[1]);
            } finally {
                rects.mockRestore();
                collection.remove();
            }
        });


        it('refreshes the collection on F5 by default', () => {
            indexingServiceMock.setup((x) => x.indexCollectionAlwaysAsync()).returns(async () => {});
            const event = new KeyboardEvent('keydown', { code: 'F5', key: 'F5', cancelable: true });
            createComponent().handleKeyboardEvent(event);
            expect(event.defaultPrevented).toBe(true);
            indexingServiceMock.verify((x) => x.indexCollectionAlwaysAsync(), Times.once());
        });

        it('refreshes for the configured shortcut and ignores repeats and the old shortcut', async () => {
            settings.refreshCollectionShortcut = 'Ctrl+KeyR';
            indexingServiceMock.setup((x) => x.indexCollectionAlwaysAsync()).returns(async () => {});
            const app = createComponent();
            const configured = new KeyboardEvent('keydown', { code: 'KeyR', key: 'r', ctrlKey: true, cancelable: true });

            app.handleKeyboardEvent(new KeyboardEvent('keydown', { code: 'F5', key: 'F5' }));
            app.handleKeyboardEvent(new KeyboardEvent('keydown', { code: 'KeyR', key: 'r', ctrlKey: true, repeat: true }));
            app.handleKeyboardEvent(configured);

            expect(configured.defaultPrevented).toBe(true);
            indexingServiceMock.verify((x) => x.indexCollectionAlwaysAsync(), Times.once());
        });

        it.each([
            { key: 'ArrowLeft', seconds: -10 },
            { key: 'ArrowRight', seconds: 10 },
        ])('uses the $key shortcut to seek by $seconds seconds', ({ key, seconds }) => {
            playbackServiceMock.reset();
            playbackServiceMock.setup((x) => x.isPlaying).returns(() => true);
            playbackServiceMock.setup((x) => x.skipBySecondsAsync(seconds)).returns(() => Promise.resolve());

            const event = new KeyboardEvent('keydown', { code: key, key, cancelable: true });
            expect(playbackServiceMock.object.isPlaying).toBe(true);
            expect(settings[key === 'ArrowLeft' ? 'skipBackwardShortcut' : 'skipForwardShortcut']).toBe(key);
            createComponent().handleKeyboardEvent(event);

            expect(event.defaultPrevented).toBe(true);
            playbackServiceMock.verify((x) => x.skipBySecondsAsync(seconds), Times.once());
        });

        it.each([
            { key: 'ArrowLeft', method: 'playPreviousAsync' as const },
            { key: 'ArrowRight', method: 'playNextAsync' as const },
        ])('uses Ctrl+$key to call $method, also when a button has focus', ({ key, method }) => {
            playbackServiceMock.reset();
            coordinatorMock.setup((x) => x[method]()).returns(() => Promise.resolve());
            const button = document.createElement('button');
            const event = new KeyboardEvent('keydown', { code: key, key, ctrlKey: true, cancelable: true });
            const app = createComponent();
            button.addEventListener('keydown', (keyboardEvent) => app.handleKeyboardEvent(keyboardEvent));
            button.dispatchEvent(event);

            expect(event.defaultPrevented).toBe(true);
            coordinatorMock.verify((x) => x[method](), Times.once());
        });

        it('honors the configured next track shortcut in the collection', () => {
            settings.nextTrackShortcut = 'Ctrl+KeyN';
            const collection = document.createElement('app-collection');
            document.body.append(collection);
            try {
                createComponent().handleKeyboardEvent(new KeyboardEvent('keydown', { key: 'n', ctrlKey: true }));
                coordinatorMock.verify((service) => service.playNextAsync(), Times.once());
            } finally {
                collection.remove();
            }
        });

        it('does not change track from a text field', () => {
            playbackServiceMock.reset();
            const input = document.createElement('input');
            const event = new KeyboardEvent('keydown', { code: 'ArrowRight', key: 'ArrowRight', ctrlKey: true, cancelable: true });
            const app = createComponent();
            input.addEventListener('keydown', (keyboardEvent) => app.handleKeyboardEvent(keyboardEvent));
            input.dispatchEvent(event);

            expect(event.defaultPrevented).toBe(false);
            coordinatorMock.verify((x) => x.playNextAsync(), Times.never());
        });

        it('does not capture arrow keys when there is no current track', () => {
            const event = new KeyboardEvent('keydown', { code: 'ArrowRight', key: 'ArrowRight', cancelable: true });
            createComponent().handleKeyboardEvent(event);

            expect(event.defaultPrevented).toBe(false);
            playbackServiceMock.verify((x) => x.skipBySecondsAsync(It.isAny()), Times.never());
        });

        it('does not capture arrow keys in editable fields', () => {
            playbackServiceMock.reset();
            playbackServiceMock.setup((x) => x.isPlaying).returns(() => true);
            const input = document.createElement('input');
            const event = new KeyboardEvent('keydown', { code: 'ArrowRight', key: 'ArrowRight', bubbles: true, cancelable: true });
            const app = createComponent();
            input.addEventListener('keydown', (keyboardEvent) => app.handleKeyboardEvent(keyboardEvent));
            input.dispatchEvent(event);

            expect(event.defaultPrevented).toBe(false);
            playbackServiceMock.verify((x) => x.skipBySecondsAsync(It.isAny()), Times.never());
        });

        it.each([
            { key: 'f', altKey: true },
            { key: 'F11', altKey: false },
        ])('toggles between the collection and Now Playing once per press of $key with altKey=$altKey', ({ key, altKey }) => {
            const app = createComponent();
            for (const tag of ['app-collection', 'app-now-playing']) {
                const page = document.createElement(tag);
                document.body.append(page);
                try {
                    app.handleKeyboardEvent(new KeyboardEvent('keydown', { key, altKey }));
                    app.handleKeyboardEvent(new KeyboardEvent('keydown', { key, altKey, repeat: true }));
                } finally {
                    page.remove();
                }
            }
            navigationServiceMock.verify((service) => service.navigateToNowPlayingAsync(), Times.once());
            navigationServiceMock.verify((service) => service.navigateToCollectionAsync(), Times.once());
        });

        it('should prevent the default action when space is pressed outside of an input element', () => {
            const event = new KeyboardEvent('keydown', { key: ' ', cancelable: true });
            createComponent().handleKeyboardEvent(event);
            expect(event.defaultPrevented).toBe(true);
        });

        it('should not prevent the default action when space is pressed inside an input element', () => {
            // Arrange
            const keyboardEventMock: IMock<KeyboardEvent> = Mock.ofType<KeyboardEvent>();
            keyboardEventMock.setup((x) => x.type).returns(() => 'keydown');
            keyboardEventMock.setup((x) => x.target).returns(() => document.createElement('input'));
            keyboardEventMock.setup((x) => x.key).returns(() => ' ');
            const app: AppComponent = createComponent();

            // Act
            app.handleKeyboardEvent(keyboardEventMock.object);

            // Assert
            keyboardEventMock.verify((x) => x.preventDefault(), Times.never());
        });

        it('should not prevent the default action when another key then space is pressed', () => {
            // Arrange
            const keyboardEventMock: IMock<KeyboardEvent> = Mock.ofType<KeyboardEvent>();
            keyboardEventMock.setup((x) => x.type).returns(() => 'keydown');
            keyboardEventMock.setup((x) => x.target).returns(() => document.createElement('div'));
            keyboardEventMock.setup((x) => x.key).returns(() => 'a');
            const app: AppComponent = createComponent();

            // Act
            app.handleKeyboardEvent(keyboardEventMock.object);

            // Assert
            keyboardEventMock.verify((x) => x.preventDefault(), Times.never());
        });
    });
});
