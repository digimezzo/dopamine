import { AfterViewInit, Component, OnDestroy, OnInit, ViewEncapsulation } from '@angular/core';
import { AppearanceServiceBase } from '../../../services/appearance/appearance.service.base';
import { NavigationServiceBase } from '../../../services/navigation/navigation.service.base';
import { animate, state, style, transition, trigger } from '@angular/animations';
import { enterLeftToRight, enterRightToLeft } from '../../animations/animations';
import { SettingsBase } from '../../../common/settings/settings.base';
import { AnimatedPage } from '../animated-page';
import { AlbumServiceBase } from '../../../services/album/album-service.base';
import { AlbumModel } from '../../../services/album/album-model';
import { PlaybackService } from '../../../services/playback/playback.service';
import { AudioVisualizer } from '../../../services/playback/audio-visualizer';
import { AudioVisualizerServiceBase } from '../../../services/audio-visualizer/audio-visualizer.service.base';
import { DocumentProxy } from '../../../common/io/document-proxy';
import { fromEvent, merge, Subscription } from 'rxjs';
import { IndexingService } from '../../../services/indexing/indexing.service';

@Component({
    selector: 'app-highlights',
    host: { style: 'display: block' },
    templateUrl: './highlights.component.html',
    styleUrls: ['./highlights.component.scss'],
    encapsulation: ViewEncapsulation.None,
    animations: [
        enterLeftToRight,
        enterRightToLeft,
        trigger('controlsVisibility', [
            state('visible', style({
                opacity: 1,
            })),
            state('hidden', style({
                opacity: 0,
            })),
            transition('hidden => visible', animate('.25s')),
            transition('visible => hidden', animate('1s')),
        ]),
    ],
    standalone: false
})
export class HighlightsComponent extends AnimatedPage implements OnInit, AfterViewInit, OnDestroy {
    private subscription: Subscription = new Subscription();
    private timerId: number = 0;
    public mostPlayedAlbums: AlbumModel[] = [];
    public animationDelays: number[] = [];
    public animationKey: number = 0;
    private previousAlbumIds: string[] = [];

    public constructor(
        public appearanceService: AppearanceServiceBase,
        private navigationService: NavigationServiceBase,
        private playbackService: PlaybackService,
        public audioVisualizerService: AudioVisualizerServiceBase,
        private audioVisualizer: AudioVisualizer,
        private documentProxy: DocumentProxy,
        private settings: SettingsBase,
        private albumService: AlbumServiceBase,
        private indexingService: IndexingService,
    ) {
        super();
    }

    public controlsVisibility: string = 'visible';

    public ngOnInit(): void {
        this.loadMostPlayedAlbums();
        this.generateRandomDelays();

        this.subscription.add(
            merge(fromEvent(document, 'mousemove'), fromEvent(document, 'mousedown')).subscribe(() => {
                this.resetTimer();
            }),
        );

        this.subscription.add(
            this.playbackService.playbackStarted$.subscribe(() => {
                this.onPlaybackStarted();
            }),
        );
        this.subscription.add(
            this.indexingService.albumArtworkChanged$.subscribe(({ albumKey, artworkId }) => {
                for (const album of this.mostPlayedAlbums) {
                    if (album.albumKey === albumKey) album.artworkId = artworkId;
                }
            }),
        );

        this.resetTimer();
    }

    public ngOnDestroy(): void {
        this.subscription.unsubscribe();
        clearTimeout(this.timerId);
    }

    private onPlaybackStarted(): void {
        const previousAlbums = this.mostPlayedAlbums.map((a) => `${a.albumKey}-${a.playCount}`);
        this.loadMostPlayedAlbums();
        const currentAlbums = this.mostPlayedAlbums.map((a) => `${a.albumKey}-${a.playCount}`);

        const hasChanged = previousAlbums.some((album, index) => album !== currentAlbums[index]);

        if (hasChanged) {
            this.generateRandomDelays();
            this.animationKey++;
            this.restartAnimations();
        }
    }

    public ngAfterViewInit(): void {
        this.setAudioVisualizer();
    }

    private loadMostPlayedAlbums(): void {
        this.mostPlayedAlbums = this.albumService.getMostPlayedAlbums(12);
    }

    private generateRandomDelays(): void {
        this.animationDelays = [];
        for (let i = 0; i < 12; i++) {
            // Generate random delay between 0 and 0.6 seconds
            const delay = Math.random() * 0.6;
            this.animationDelays.push(delay);
        }
    }

    public async goBackToCollectionAsync(): Promise<void> {
        await this.navigationService.navigateToCollectionAsync();
    }

    private resetTimer(): void {
        clearTimeout(this.timerId);

        this.controlsVisibility = 'visible';

        if (this.settings.keepPlaybackControlsVisibleOnNowPlayingPage) {
            return;
        }

        this.timerId = window.setTimeout(() => {
            this.controlsVisibility = 'hidden';
        }, 5000);
    }

    public async onAlbumClickAsync(album: AlbumModel | undefined): Promise<void> {
        if (!album) {
            return;
        }

        await this.playbackService.enqueueAndPlayAlbumAsync(album);
    }

    private setAudioVisualizer(): void {
        const canvas: HTMLCanvasElement = this.documentProxy.getCanvasById('highlightsAudioVisualizer');
        this.audioVisualizer.connectCanvas(canvas);
    }

    private restartAnimations(): void {
        setTimeout(() => {
            const squares = document.querySelectorAll('.square');
            squares.forEach((square) => {
                const element = square as HTMLElement;
                const animation = element.style.animation;
                element.style.animation = 'none';
                // Trigger reflow
                void element.offsetHeight;
                element.style.animation = animation;
            });
        }, 0);
    }
}
