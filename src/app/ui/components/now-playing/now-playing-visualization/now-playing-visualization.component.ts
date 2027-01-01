import { AfterViewInit, Component, ElementRef, Input, NgZone, OnDestroy, OnInit, ViewChild, ViewEncapsulation } from '@angular/core';
import { Subscription } from 'rxjs';
import { Constants } from '../../../../common/application/constants';
import { SettingsBase } from '../../../../common/settings/settings.base';
import { AlbumAccentColorService } from '../../../../services/album-accent-color/album-accent-color.service';
import { AppearanceServiceBase } from '../../../../services/appearance/appearance.service.base';
import { PlaybackInformation } from '../../../../services/playback-information/playback-information';
import { PlaybackInformationService } from '../../../../services/playback-information/playback-information.service';
import { PlaybackCoordinator } from '../../../../services/playback/playback-coordinator';
import { PlaybackService } from '../../../../services/playback/playback.service';
import { VisualizationMath } from './visualization-math';
import { Visualization } from './visualizations/visualization';
import { createVisualizations } from './visualizations/visualizations';

// The same logo which app-playback-cover-art shows for a missing cover, in a 256 x 256 box
const logoPath: string =
    'M 208.79492 0 L 208.79492 85.669922 A 104.26329 104.26329 0 0 0 128.05273 47.373047 A 104.26329 104.26329 0 0 0 23.789062 151.63672 A 104.26329 104.26329 0 0 0 128.05273 255.90039 A 104.26329 104.26329 0 0 0 232.31641 151.63672 A 104.26329 104.26329 0 0 0 232.30859 150.50391 L 232.31055 150.50391 L 232.31055 0 L 208.79492 0 z M 128.05273 71.195312 A 80.750832 80.441704 0 0 1 208.79492 150.50391 A 80.750832 80.441704 0 0 1 208.80273 151.63672 A 80.750832 80.441704 0 0 1 128.05273 232.07812 A 80.750832 80.441704 0 0 1 47.302734 151.63672 A 80.750832 80.441704 0 0 1 128.05273 71.195312 z M 127.9707 134.98047 A 16.65657 16.65657 0 0 0 111.39648 151.63672 A 16.65657 16.65657 0 0 0 128.05273 168.29297 A 16.65657 16.65657 0 0 0 144.70898 151.63672 A 16.65657 16.65657 0 0 0 128.05273 134.98047 A 16.65657 16.65657 0 0 0 127.9707 134.98047 z';

@Component({
    selector: 'app-now-playing-visualization',
    host: { style: 'display: block; width: 100%; height: 100%;' },
    templateUrl: './now-playing-visualization.component.html',
    styleUrls: ['./now-playing-visualization.component.scss'],
    encapsulation: ViewEncapsulation.None,
    standalone: false,
})
export class NowPlayingVisualizationComponent implements OnInit, AfterViewInit, OnDestroy {
    @ViewChild('canvas') public canvas: ElementRef<HTMLCanvasElement>;
    @Input() public controlsHidden: boolean = false;

    public readonly visualizations: Visualization[] = createVisualizations();
    public selected: Visualization = this.visualizations[0];

    private trackTitle: string = '';
    private trackArtists: string = '';

    private subscription: Subscription = new Subscription();
    private readonly reduceMotion: boolean = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    private animationFrameId: number = 0;
    private lastFrameTime: number = 0;
    private quietSeconds: number = 0;

    private source: AnalyserNode | undefined;
    private analyser: AnalyserNode | undefined;
    private data: Uint8Array<ArrayBuffer> = new Uint8Array(0);

    private readonly targets: Float32Array = new Float32Array(64);
    private readonly bands: Float32Array = new Float32Array(64);
    private colors: string[] = [];
    private cover: HTMLImageElement | undefined;
    private trackImageUrl: string = '';
    private imageUrl: string | undefined;
    private isCoverMissing: boolean = false;
    private readonly logo: Path2D = new Path2D(logoPath);
    private fade: number = 1;
    // Height at the bottom which is currently covered by the playback controls
    private inset: number | undefined;

    public constructor(
        private playbackService: PlaybackService,
        private playbackCoordinator: PlaybackCoordinator,
        private playbackInformationService: PlaybackInformationService,
        private albumAccentColorService: AlbumAccentColorService,
        private appearanceService: AppearanceServiceBase,
        private settings: SettingsBase,
        private zone: NgZone,
    ) {}

    // While radio is active, the page is about the station instead of the last track
    public get title(): string {
        const station = this.playbackCoordinator.radioStation;

        return station == undefined ? this.trackTitle : (this.playbackCoordinator.radioTitle?.title ?? station.name);
    }

    public get artists(): string {
        const station = this.playbackCoordinator.radioStation;

        if (station == undefined) {
            return this.trackArtists;
        }

        const radioTitle = this.playbackCoordinator.radioTitle;

        // Without a song title, the station name is already the title
        return radioTitle == undefined ? '' : [radioTitle.artist, station.name].filter((x) => x !== '').join(' · ');
    }

    public select(visualization: Visualization): void {
        if (visualization === this.selected) {
            return;
        }

        this.selected = visualization;
        this.settings.nowPlayingVisualization = visualization.id;
        this.fade = 0;
        // Also redraw when paused
        this.quietSeconds = 0;
    }

    public async ngOnInit(): Promise<void> {
        this.selected = this.visualizations.find((x) => x.id === this.settings.nowPlayingVisualization) ?? this.visualizations[0];

        const update = (information: PlaybackInformation): void => void this.showAsync(information);

        this.subscription.add(this.playbackInformationService.playingNextTrack$.subscribe(update));
        this.subscription.add(this.playbackInformationService.playingPreviousTrack$.subscribe(update));
        this.subscription.add(this.playbackInformationService.playingNoTrack$.subscribe(update));

        await this.showAsync(await this.playbackInformationService.getCurrentPlaybackInformationAsync());
    }

    public ngAfterViewInit(): void {
        // Drawing doesn't change any bindings, so it must not trigger change detection on every frame.
        this.zone.runOutsideAngular(() => {
            this.animationFrameId = requestAnimationFrame((time: number) => this.animate(time));
        });
    }

    public ngOnDestroy(): void {
        cancelAnimationFrame(this.animationFrameId);
        this.subscription.unsubscribe();
        this.disconnectAnalyser();
    }

    private async showAsync(information: PlaybackInformation): Promise<void> {
        this.trackTitle = information.track?.title ?? '';
        this.trackArtists = information.track?.artists ?? '';
        this.trackImageUrl = information.imageUrl;
        this.quietSeconds = 0;

        await this.loadCoverAsync();
    }

    // While radio is active, the cover is the logo of the station instead of the cover of the last track
    private get coverUrl(): string {
        const station = this.playbackCoordinator.radioStation;

        if (station == undefined) {
            return this.trackImageUrl;
        }

        // Same rule as app-radio-station-logo
        return /^https?:\/\//i.test(station.imageUrl ?? '') ? station.imageUrl : '';
    }

    private async loadCoverAsync(): Promise<void> {
        const imageUrl: string = this.coverUrl;

        if (imageUrl === this.imageUrl) {
            return;
        }

        this.imageUrl = imageUrl;

        if (imageUrl === '' || imageUrl === Constants.emptyImage) {
            this.showLogo();
            return;
        }

        // The previous cover and its colors stay until both of the new ones are ready, so that they change together
        const image: HTMLImageElement = new Image();
        image.onload = async () => {
            // Some SVG images have no size of their own and can't be drawn
            if (image.naturalWidth === 0 || image.naturalHeight === 0) {
                if (this.imageUrl === imageUrl) {
                    this.showLogo();
                }

                return;
            }

            const colors: string[] = await this.albumAccentColorService.getPaletteAsync(image);

            // Another track may have started while the colors were being extracted
            if (this.imageUrl === imageUrl) {
                this.cover = image;
                this.colors = colors;
                this.isCoverMissing = false;
                this.quietSeconds = 0;
            }
        };
        image.onerror = () => {
            if (this.imageUrl === imageUrl) {
                this.showLogo();
            }
        };
        image.referrerPolicy = 'no-referrer';
        image.src = imageUrl;
    }

    private showLogo(): void {
        this.cover = undefined;
        this.colors = [];
        this.isCoverMissing = true;
        this.quietSeconds = 0;
    }

    // The audio player or the source (tracks or radio), and with it the analyser, can be replaced while this page is open
    private connectAnalyser(): void {
        const source: AnalyserNode | undefined = this.playbackCoordinator.analyser;

        if (source === this.source) {
            return;
        }

        this.disconnectAnalyser();

        if (source == undefined) {
            return;
        }

        // A separate, finer analyser leaves the one of the small visualizer untouched
        this.source = source;
        this.analyser = source.context.createAnalyser();
        // A short window and no smoothing here, so that the picture keeps up with the sound
        this.analyser.fftSize = 1024;
        this.analyser.smoothingTimeConstant = 0;
        this.data = new Uint8Array(this.analyser.frequencyBinCount);
        source.connect(this.analyser);
    }

    private disconnectAnalyser(): void {
        if (this.source && this.analyser) {
            this.source.disconnect(this.analyser);
        }

        this.source = undefined;
        this.analyser = undefined;
    }

    private animate(time: number): void {
        this.animationFrameId = requestAnimationFrame((t: number) => this.animate(t));

        // The frame rate setting is meant for the small visualizer and defaults to 10, which is too slow here
        const frameRate: number = Math.max(60, this.settings.audioVisualizerFrameRate);

        if (time - this.lastFrameTime < 1000 / frameRate - 2) {
            return;
        }

        const elapsed: number = Math.min(0.1, (time - this.lastFrameTime) / 1000);
        this.lastFrameTime = time;
        this.renderFrame(elapsed);
    }

    private renderFrame(elapsed: number): void {
        this.connectAnalyser();
        // The station can change without any information about tracks changing
        void this.loadCoverAsync();

        const isPaused: boolean =
            this.playbackCoordinator.activeSource === 'radio'
                ? this.playbackCoordinator.isPaused
                : !this.playbackService.isPlaying || this.playbackService.audioPlayer.isPaused;
        this.quietSeconds = isPaused ? this.quietSeconds + elapsed : 0;

        const canvas: HTMLCanvasElement = this.canvas.nativeElement;
        const dpr: number = window.devicePixelRatio || 1;
        const width: number = canvas.clientWidth;
        const height: number = canvas.clientHeight;
        const resized: boolean = canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr);

        const targetInset: number = this.controlsHidden ? 0 : 80;
        const isSliding: boolean = this.inset !== targetInset;

        if (this.inset == undefined || this.reduceMotion || Math.abs(targetInset - this.inset) < 0.5) {
            this.inset = targetInset;
        } else {
            this.inset += (targetInset - this.inset) * (1 - Math.exp(-elapsed / 0.18));
        }

        // Everything has settled after a few seconds of silence: keep the last picture and save CPU
        if (this.quietSeconds > 3 && !resized && !isSliding) {
            return;
        }

        if (resized) {
            canvas.width = Math.round(width * dpr);
            canvas.height = Math.round(height * dpr);
        }

        const context: CanvasRenderingContext2D | null = canvas.getContext('2d');

        if (context == undefined) {
            return;
        }

        this.targets.fill(0);

        if (this.analyser && !isPaused) {
            this.analyser.getByteFrequencyData(this.data);
            VisualizationMath.toLogBands(this.data, this.analyser.context.sampleRate, this.targets);
        }

        for (let i: number = 0; i < this.bands.length; i++) {
            this.bands[i] = VisualizationMath.smooth(this.bands[i], this.targets[i], elapsed);
        }

        const bass: number = Math.pow(VisualizationMath.average(this.bands, 0, 14), 2);
        const mids: number = VisualizationMath.average(this.bands, 14, 40);
        const highs: number = VisualizationMath.average(this.bands, 40, 64);

        context.setTransform(dpr, 0, 0, dpr, 0, 0);
        context.clearRect(0, 0, width, height);

        this.fade = this.reduceMotion ? 1 : Math.min(1, this.fade + elapsed / 0.4);
        canvas.style.opacity = `${this.fade}`;

        const colors: string[] = this.getVisualizationColors();

        this.selected.draw({
            context,
            width,
            height,
            inset: this.inset,
            // The switcher takes some extra room while the controls are shown
            contentBottom: height - this.inset - 70 - 22 * (this.inset / 80),
            elapsed,
            bands: this.bands,
            bass,
            mids,
            highs,
            colors,
            isPaused,
            reduceMotion: this.reduceMotion,
            drawArtwork: (x: number, y: number, radius: number) => {
                if (this.isCoverMissing) {
                    this.drawLogo(context, x, y, radius, this.reduceMotion ? 0 : bass);
                } else {
                    this.drawCover(context, x, y, radius);
                }
            },
        });
    }

    private getColors(): string[] {
        if (this.colors.length > 0) {
            return this.colors;
        }

        // Without a cover, use the colors of the logo
        const accent = this.appearanceService.accentRgbColor;
        const accentColor: string = `rgb(${accent.red}, ${accent.green}, ${accent.blue})`;

        return [this.getThemeColor('--theme-primary-color', accentColor), this.getThemeColor('--theme-secondary-color', accentColor)];
    }

    // Mina needs three colors: one for herself, one for her decks and one for her clothes
    private getVisualizationColors(): string[] {
        const colors: string[] = this.getColors();

        if (this.selected.id !== 'dj' || colors.length >= 3) {
            return colors;
        }

        return [colors[0], colors[1] ?? colors[0], this.getThemeColor('--theme-primary-text', '#fff')];
    }

    private getThemeColor(name: string, fallback: string): string {
        return getComputedStyle(this.canvas.nativeElement).getPropertyValue(name).trim() || fallback;
    }

    private drawCover(context: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
        // Still loading
        if (this.cover == undefined) {
            return;
        }

        context.save();
        context.beginPath();
        context.arc(x, y, radius, 0, Math.PI * 2);
        context.clip();

        // Fill the circle, cropping covers that aren't square
        const side: number = Math.min(this.cover.naturalWidth, this.cover.naturalHeight);
        const left: number = (this.cover.naturalWidth - side) / 2;
        const top: number = (this.cover.naturalHeight - side) / 2;
        context.drawImage(this.cover, left, top, side, side, x - radius, y - radius, radius * 2, radius * 2);
        context.restore();
    }

    private drawLogo(context: CanvasRenderingContext2D, x: number, y: number, radius: number, bass: number): void {
        const primary: string = this.getThemeColor('--theme-primary-color', this.getColors()[0]);
        const secondary: string = this.getThemeColor('--theme-secondary-color', primary);

        context.save();
        context.fillStyle = this.getThemeColor('--theme-album-cover-background', 'rgba(127, 127, 127, 0.15)');
        context.beginPath();
        context.arc(x, y, radius, 0, Math.PI * 2);
        context.fill();

        // The logo takes 45% of the circle and beats more strongly than the circle itself
        const scale: number = ((radius * 0.9) / 256) * (1 + bass * 0.2);
        context.translate(x, y);
        context.scale(scale, scale);
        context.translate(-128, -128);

        const gradient: CanvasGradient = context.createLinearGradient(0, 0, 256, 256);
        gradient.addColorStop(0.3, primary);
        gradient.addColorStop(1, secondary);
        context.fillStyle = gradient;
        context.fill(this.logo);
        context.restore();
    }
}
