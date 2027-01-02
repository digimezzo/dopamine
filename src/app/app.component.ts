import { PlaybackCoordinator } from './services/playback/playback-coordinator';
import { MatDialog } from '@angular/material/dialog';
import { RouterOutlet } from '@angular/router';
import { CollectionComponent } from './ui/components/collection/collection.component';
import { PlaybackQueueComponent } from './ui/components/playback-queue/playback-queue.component';
import { KeyboardShortcutsDialogComponent } from './ui/components/dialogs/keyboard-shortcuts-dialog/keyboard-shortcuts-dialog.component';
import { Component, HostListener, OnInit, ViewChild } from '@angular/core';
import { MatDrawer } from '@angular/material/sidenav';
import log from 'electron-log';
import * as os from 'os';
import { Subscription } from 'rxjs';
import { ProductInformation } from './common/application/product-information';
import { Logger } from './common/logger';
import { PromiseUtils } from './common/utils/promise-utils';
import { IntegrationTestRunner } from './testing/integration-test-runner';
import { AppConfig } from '../environments/environment';
import { NavigationServiceBase } from './services/navigation/navigation.service.base';
import { AppearanceServiceBase } from './services/appearance/appearance.service.base';
import { TranslatorServiceBase } from './services/translator/translator.service.base';
import { ScrobblingService } from './services/scrobbling/scrobbling.service';
import { TrayServiceBase } from './services/tray/tray.service.base';
import { MediaSessionService } from './services/media-session/media-session.service';
import { EventListenerServiceBase } from './services/event-listener/event-listener.service.base';
import { AddToPlaylistMenu } from './ui/components/add-to-playlist-menu';
import { DesktopBase } from './common/io/desktop.base';
import { FileAccessBase } from './common/io/file-access.base';
import { LifetimeService } from './services/lifetime/lifetime.service';
import { AudioVisualizer } from './services/playback/audio-visualizer';
import { DiscordService } from './services/discord/discord.service';
import { DockService } from './services/dock/dock.service';
import { DatabaseMigratorBase } from './data/database-migrator.base';
import { RatingBackupService } from './services/rating-backup/rating-backup.service';
import { TrackRepositoryBase } from './data/repositories/track-repository.base';
import { IndexingService } from './services/indexing/indexing.service';
import { FolderServiceBase } from './services/folder/folder.service.base';
import { SettingsBase } from './common/settings/settings.base';
import { KeyboardShortcut } from './common/keyboard-shortcut';
import { PlaybackService } from './services/playback/playback.service';

@Component({
    selector: 'app-root',
    templateUrl: './app.component.html',
    styleUrls: ['./app.component.scss'],
    standalone: false
})
export class AppComponent implements OnInit {
    private readonly playerSelector = 'app-collection-playback-pane, app-now-playing-playback-pane';
    private lastPageFocus?: HTMLElement;
    private subscription: Subscription = new Subscription();

    public constructor(
        private databaseMigrator: DatabaseMigratorBase,
        private navigationService: NavigationServiceBase,
        private appearanceService: AppearanceServiceBase,
        private translatorService: TranslatorServiceBase,
        private discordService: DiscordService,
        private dockService: DockService,
        private scrobblingService: ScrobblingService,
        private trayService: TrayServiceBase,
        private mediaSessionService: MediaSessionService,
        private eventListenerService: EventListenerServiceBase,
        public lifetimeService: LifetimeService,
        private addToPlaylistMenu: AddToPlaylistMenu,
        private desktop: DesktopBase,
        private logger: Logger,
        private audioVisualizer: AudioVisualizer,
        private integrationTestRunner: IntegrationTestRunner,
        private ratingBackupService: RatingBackupService,
        private trackRepository: TrackRepositoryBase,
        private indexingService: IndexingService,
        private folderService: FolderServiceBase,
        private fileAccess: FileAccessBase,
        private settings: SettingsBase,
        private playbackService: PlaybackService,
        private dialog: MatDialog,
        private playbackCoordinator: PlaybackCoordinator,
    ) {
        log.create('renderer');
        log.transports.file.resolvePath = () =>
            this.fileAccess.joinPath([this.desktop.getApplicationDataDirectory(), 'logs', 'Dopamine.log']);
    }

    @ViewChild(PlaybackQueueComponent) public queue?: PlaybackQueueComponent;
    @ViewChild(RouterOutlet) public outlet?: RouterOutlet;
    @ViewChild('playbackQueueDrawer') public playbackQueueDrawer: MatDrawer | undefined = undefined;

    @HostListener('document:keydown', ['$event'])
    public handleKeyboardEvent(event: KeyboardEvent): void {
        if (event.defaultPrevented || event.isComposing) {
            return;
        }

        if (event.key === ' ' || event.code === 'Space') {
            const modified = this.hasControlModifier(event);
            if (event.shiftKey || event.altKey || (event.metaKey && !modified) || document.querySelector('mat-dialog-container, [role="menu"]')) {
                return;
            }

            if (!modified && this.isInteractiveTarget(event.target)) {
                return;
            }

            event.preventDefault();
            if (!event.repeat && (modified || document.querySelector('app-collection, app-now-playing'))) {
                void this.playbackCoordinator.togglePlaybackAsync();
            }
            return;
        }

        if (KeyboardShortcut.matches(event, this.settings.refreshCollectionShortcut)) {
            event.preventDefault();
            if (!event.repeat) {
                void this.indexingService.indexCollectionAlwaysAsync().catch((error: unknown) => {
                    this.logger.error(error, 'Could not refresh collection', 'AppComponent', 'handleKeyboardEvent');
                });
            }
            return;
        }

        if (this.handleTrackShortcut(event)) {
            return;
        }
        if (this.playbackService.isPlaying && !this.isInteractiveTarget(event.target)) {
            let skipSeconds: number | undefined;
            if (KeyboardShortcut.matches(event, this.settings.skipBackwardShortcut)) {
                skipSeconds = -10;
            } else if (KeyboardShortcut.matches(event, this.settings.skipForwardShortcut)) {
                skipSeconds = 10;
            }

            if (skipSeconds != undefined) {
                event.preventDefault();
                void this.playbackService.skipBySecondsAsync(skipSeconds).catch((error: unknown) => {
                    this.logger.error(error, 'Could not skip playback', 'AppComponent', 'handleKeyboardEvent');
                });
                return;
            }
        }
        if (this.handlePlayerShortcut(event)) {
            event.preventDefault();
            return;
        }
    }

    private handleTrackShortcut(event: KeyboardEvent): boolean {
        const shortcut: string | undefined = KeyboardShortcut.fromEvent(event);

        // Shortcuts which the user assigned to other actions take precedence over these.
        if (
            shortcut === undefined ||
            [this.settings.searchShortcut, this.settings.skipBackwardShortcut, this.settings.skipForwardShortcut].includes(shortcut) ||
            (shortcut !== this.settings.previousTrackShortcut && shortcut !== this.settings.nextTrackShortcut)
        ) {
            return false;
        }

        // Ctrl+Arrow moves the cursor by word in text fields. Buttons and sliders keep focus
        // after a click, so they only block shortcuts without a modifier.
        const isBlocked: boolean = shortcut.includes('+') ? this.isTextEntryTarget(event.target) : this.isInteractiveTarget(event.target);

        if (isBlocked) {
            return false;
        }

        if (this.hasControlModifier(event) && (shortcut === 'Ctrl+ArrowLeft' || shortcut === 'Ctrl+ArrowRight') && this.handlePlayerShortcut(event)) {
            event.preventDefault();
            return true;
        }

        event.preventDefault();

        if (!event.repeat) {
            const skip: Promise<void> =
                shortcut === this.settings.previousTrackShortcut
                    ? this.playbackCoordinator.playPreviousAsync()
                    : this.playbackCoordinator.playNextAsync();

            void skip.catch((error: unknown) => {
                this.logger.error(error, 'Could not change track', 'AppComponent', 'handleTrackShortcut');
            });
        }

        return true;
    }

    public async ngOnInit(): Promise<void> {
        if (!AppConfig.production) {
            this.logger.info('Executing integration tests', 'AppComponent', 'ngOnInit');
            // await this.integrationTestRunner.executeTestsAsync();
        }

        this.logger.info(
            `+++ Started ${ProductInformation.applicationName} ${ProductInformation.applicationVersion} +++`,
            'AppComponent',
            'ngOnInit',
        );

        this.logger.info(
            `Operating system: ${os.type()} ${os.release()} (${os.platform()} ${os.arch()})`,
            'AppComponent',
            'ngOnInit',
        );

        this.subscription.add(
            this.navigationService.showPlaybackQueueRequested$.subscribe(() => {
                if (this.playbackQueueDrawer != undefined) {
                    PromiseUtils.noAwait(this.playbackQueueDrawer.toggle());
                }
            }),
        );

        // Re-attempt backup/restore once indexing completes, because tracks may not be available early at startup.
        this.subscription.add(
            this.indexingService.indexingFinished$.subscribe(() => {
                PromiseUtils.noAwait(this.createInitialRatingsBackupAndAutoRestoreIfNeededAsync());
            }),
        );

        // Folder add/remove can change which tracks are present, so run backup/restore immediately on the current indexed tracks.
        this.subscription.add(
            this.folderService.foldersChanged$.subscribe(() => {
                PromiseUtils.noAwait(this.resetGuardAndRetryRatingsRestoreAsync());
            }),
        );

        this.databaseMigrator.migrate();

        this.audioVisualizer.initialize();
        await this.addToPlaylistMenu.initializeAsync();
        this.discordService.initialize();
        await this.appearanceService.applyAppearanceAsync();
        this.translatorService.applyLanguage();
        this.trayService.updateTrayContextMenu();
        this.mediaSessionService.initialize();
        this.dockService.initialize();
        this.scrobblingService.initialize();
        this.eventListenerService.listenToEvents();
        this.lifetimeService.initialize();
        await this.navigationService.navigateToLoadingAsync();
    }

    private async createInitialRatingsBackupAndAutoRestoreIfNeededAsync(): Promise<void> {
        try {
            const tracks = this.trackRepository.getVisibleTracks();

            if (tracks != undefined && tracks.length > 0) {
                // Restore is intentionally tied to indexing completion only.
                await this.ratingBackupService.createInitialBackupFromTracksAsync(tracks);
                await this.ratingBackupService.tryAutoRestoreOnStartupAsync(tracks);
                await this.ratingBackupService.syncBackupFromTracksAsync(tracks);
            }
        } catch (e: unknown) {
            this.logger.error(
                e,
                'Could not create initial ratings backup or auto-restore ratings',
                'AppComponent',
                'createInitialRatingsBackupAndAutoRestoreIfNeededAsync',
            );
        }
    }

    private async resetGuardAndRetryRatingsRestoreAsync(): Promise<void> {
        await this.ratingBackupService.resetAutoRestoreGuardAsync();
        await this.createInitialRatingsBackupAndAutoRestoreIfNeededAsync();
    }

    private isTextEntryTarget(target: EventTarget | null): boolean {
        return (
            target instanceof HTMLElement &&
            target.closest(
                'input:not([type="checkbox"]):not([type="radio"]):not([type="range"]), textarea, [contenteditable]:not([contenteditable="false"])',
            ) != null
        );
    }

    private hasControlModifier(event: KeyboardEvent): boolean {
        return event.metaKey ? !event.ctrlKey && navigator.platform.startsWith('Mac') : event.ctrlKey;
    }

    private handlePlayerShortcut(event: KeyboardEvent): boolean {
        const modified = this.hasControlModifier(event);
        if ((event.metaKey && !modified) || document.querySelector('mat-dialog-container, [role="menu"]')) {
            return false;
        }

        const shortcut = KeyboardShortcut.fromEvent(event);
        if ((shortcut === 'Alt+KeyF' || shortcut === 'F11') && shortcut !== this.settings.searchShortcut) {
            if (this.isTextEntryTarget(event.target)) {
                return false;
            }
            if (document.querySelector('app-now-playing')) {
                if (!event.repeat) {
                    void this.navigationService.navigateToCollectionAsync();
                }
                return true;
            }
            if (document.querySelector('app-collection')) {
                if (!event.repeat) {
                    void this.navigationService.navigateToNowPlayingAsync();
                }
                return true;
            }
            return false;
        }

        if (document.querySelector('app-now-playing') && shortcut !== undefined && shortcut === this.settings.searchShortcut) {
            if (!event.repeat) {
                void this.navigationService.navigateToCollectionAsync().then(() => {
                    requestAnimationFrame(() => {
                        const search = document.querySelector<HTMLInputElement>('app-search-box input');
                        search?.focus();
                        search?.select();
                    });
                });
            }
            return true;
        }

        if (event.altKey) {
            return false;
        }

        const editing = this.isTextEntryTarget(event.target);
        if (event.key === '?' && !modified && !editing) {
            if (!event.repeat) {
                this.dialog.open(KeyboardShortcutsDialogComponent, { width: '480px', ariaLabel: this.translatorService.get('keyboard-shortcuts') });
            }
            return true;
        }

        if (event.shiftKey && !modified && !editing && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
            if (!event.repeat) {
                void (event.key === 'ArrowRight' ? this.playbackCoordinator.playNextAsync() : this.playbackCoordinator.playPreviousAsync());
            }
            return true;
        }

        const playerFocused = event.target instanceof HTMLElement && event.target.matches(this.playerSelector);
        const volumeShortcut = modified && event.shiftKey;
        const plainArrow = playerFocused && !modified && !event.shiftKey;
        if ((volumeShortcut || plainArrow) && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
            const step = event.key === 'ArrowUp' ? 5 : -5;
            this.playbackService.volume = (Math.round(this.playbackService.volume * 100) + step) / 100;
            return true;
        }

        if (!modified) {
            return false;
        }

        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            if (editing && !event.shiftKey) {
                return false;
            }
            return this.moveCollectionFocus(event.key === 'ArrowRight' ? 1 : -1, event.shiftKey);
        }

        if (event.shiftKey) {
            return false;
        }

        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            const player = document.querySelector<HTMLElement>(this.playerSelector);
            const page = document.querySelector('app-collection, app-now-playing');
            if (!player || !page) {
                return false;
            }
            if (event.key === 'ArrowDown') {
                if (document.activeElement instanceof HTMLElement && page.contains(document.activeElement) && !player.contains(document.activeElement)) {
                    this.lastPageFocus = document.activeElement;
                }
                player.tabIndex = -1;
                player.focus();
            } else {
                if (this.lastPageFocus && page.contains(this.lastPageFocus) && this.lastPageFocus.getClientRects().length) {
                    this.lastPageFocus.focus();
                } else {
                    this.focusSection(page.querySelector('as-split-area') ?? page);
                }
            }
            return true;
        }

        const key = event.key?.toLowerCase();
        if (event.repeat) {
            return ['l', 'r', 'q', 'm', 'j'].includes(key);
        }

        switch (key) {
            case 'm':
                this.playbackService.toggleMute();
                return true;
            case 'q':
                if (this.playbackQueueDrawer?.opened) {
                    void this.playbackQueueDrawer.close();
                } else {
                    void this.openQueueAsync();
                }
                return true;
            case 'j':
                void this.jumpToPlayingTrackAsync();
                return true;
            case 'l':
                this.playbackService.toggleRepeatOne();
                return true;
            case 'r':
                this.playbackService.toggleIsShuffled();
                return true;
        }
        return false;
    }

    private async openQueueAsync(): Promise<void> {
        if (!this.playbackQueueDrawer || !this.queue) {
            return;
        }

        if (!this.playbackQueueDrawer.opened) {
            this.navigationService.refreshPlaybackQueueList();
            await this.playbackQueueDrawer.open();
        }
        if (this.playbackQueueDrawer?.opened) {
            this.queue?.focusPlayingTrack();
        }
    }

    private async jumpToPlayingTrackAsync(): Promise<void> {
        if (!this.playbackService.currentTrack) {
            return;
        }

        if (!this.settings.showTracksPage) {
            await this.openQueueAsync();
            return;
        }

        if (this.playbackQueueDrawer?.opened) {
            await this.playbackQueueDrawer.close();
        }
        if (!(this.outlet?.isActivated && this.outlet.component instanceof CollectionComponent)) {
            await this.navigationService.navigateToCollectionAsync();
        }
        if (this.outlet?.isActivated && this.outlet.component instanceof CollectionComponent) {
            this.outlet.component.showPlayingTrack();
        }
    }

    private moveCollectionFocus(direction: number, headers: boolean): boolean {
        const collection = document.querySelector('app-collection');
        if (!collection) {
            return false;
        }

        const selector = headers ? 'app-sub-menu-item' : 'as-split-area';
        const sections = Array.from(collection.querySelectorAll<HTMLElement>(selector)).filter(
            (section) => section.getClientRects().length > 0,
        );
        if (!sections.length) {
            return false;
        }

        const current = sections.findIndex((section) => headers
            ? section.querySelector('.sub-menu__selected-item') != null
            : section.contains(document.activeElement));
        const index = current === -1 ? (direction === 1 ? 0 : sections.length - 1) :
            (current + direction + sections.length) % sections.length;
        const section = sections[index];
        if (headers) {
            section.click();
            section.focus();
        } else {
            this.focusSection(section);
        }
        return true;
    }

    private focusSection(section: Element): void {
        const items = section.querySelectorAll<HTMLElement>('[appKeyboardItem], button:enabled, [tabindex="0"], input:enabled, a[href]');
        const visible = Array.from(items).filter((item) => item.getClientRects().length > 0);
        const first = visible.find((item) => item.hasAttribute('appKeyboardItem')) ?? visible[0];
        first?.focus();
    }

    private isInteractiveTarget(target: EventTarget | null): boolean {
        return (
            target instanceof HTMLElement &&
            target.closest(
                'input, textarea, select, button, [role="button"], a[href], [role="combobox"], [role="listbox"], [role="option"], [role="slider"], [role="tab"], [role="radio"], [contenteditable]:not([contenteditable="false"])',
            ) != null
        );
    }
}
