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

// The same logo which app-playback-cover-art shows for a missing cover, in a 256 x 256 box
const logoPath: string =
    'M 208.79492 0 L 208.79492 85.669922 A 104.26329 104.26329 0 0 0 128.05273 47.373047 A 104.26329 104.26329 0 0 0 23.789062 151.63672 A 104.26329 104.26329 0 0 0 128.05273 255.90039 A 104.26329 104.26329 0 0 0 232.31641 151.63672 A 104.26329 104.26329 0 0 0 232.30859 150.50391 L 232.31055 150.50391 L 232.31055 0 L 208.79492 0 z M 128.05273 71.195312 A 80.750832 80.441704 0 0 1 208.79492 150.50391 A 80.750832 80.441704 0 0 1 208.80273 151.63672 A 80.750832 80.441704 0 0 1 128.05273 232.07812 A 80.750832 80.441704 0 0 1 47.302734 151.63672 A 80.750832 80.441704 0 0 1 128.05273 71.195312 z M 127.9707 134.98047 A 16.65657 16.65657 0 0 0 111.39648 151.63672 A 16.65657 16.65657 0 0 0 128.05273 168.29297 A 16.65657 16.65657 0 0 0 144.70898 151.63672 A 16.65657 16.65657 0 0 0 128.05273 134.98047 A 16.65657 16.65657 0 0 0 127.9707 134.98047 z';

interface Spark {
    angle: number;
    distance: number;
    life: number;
    color: string;
}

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
    private sparks: Spark[] = [];
    private colors: string[] = [];
    private cover: HTMLImageElement | undefined;
    private trackImageUrl: string = '';
    private imageUrl: string | undefined;
    private isCoverMissing: boolean = false;
    private readonly logo: Path2D = new Path2D(logoPath);
    private phase: number = 0;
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

    public async ngOnInit(): Promise<void> {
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
        this.cover = undefined;
        this.colors = [];
        this.isCoverMissing = false;
        this.quietSeconds = 0;

        if (imageUrl === '' || imageUrl === Constants.emptyImage) {
            this.isCoverMissing = true;
            return;
        }

        const image: HTMLImageElement = new Image();
        image.onload = () => {
            if (this.imageUrl === imageUrl) {
                // Some SVG images have no size of their own and can't be drawn
                this.isCoverMissing = image.naturalWidth === 0 || image.naturalHeight === 0;
                this.cover = image;
                this.quietSeconds = 0;
            }
        };
        image.onerror = () => {
            if (this.imageUrl === imageUrl) {
                this.isCoverMissing = true;
                this.quietSeconds = 0;
            }
        };
        image.referrerPolicy = 'no-referrer';
        image.src = imageUrl;

        const colors: string[] = await this.albumAccentColorService.getPaletteAsync(imageUrl);

        // Another track may have started while the colors were being extracted
        if (this.imageUrl === imageUrl) {
            this.colors = colors;
            this.quietSeconds = 0;
        }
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
        this.analyser.fftSize = 2048;
        this.analyser.smoothingTimeConstant = 0.5;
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

        // The frame rate setting is meant for the small visualizer and defaults to 10, which is too choppy here
        const frameRate: number = Math.max(30, this.settings.audioVisualizerFrameRate);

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

        if (!isPaused && !this.reduceMotion) {
            this.phase += elapsed * (0.4 + mids * 1.6);
        }

        context.setTransform(dpr, 0, 0, dpr, 0, 0);
        context.clearRect(0, 0, width, height);

        const colors: string[] = this.getColors();
        // The cover and its ring live between the title bar and the title of the song
        const top: number = 46;
        const bottom: number = height - this.inset - 70;
        const centerX: number = width / 2;
        const centerY: number = (top + bottom) / 2;
        const baseRadius: number = Math.max(20, Math.min(width * 0.2, ((bottom - top) / 2 - 10) / 1.75));
        const radius: number = baseRadius * (1 + (this.reduceMotion ? 0 : bass * 0.08));

        this.drawWaves(context, width, height, this.inset, colors, mids, bass);
        this.drawRing(context, centerX, centerY, radius, colors);
        this.drawSparks(context, centerX, centerY, radius, colors, highs, elapsed, isPaused);
        if (this.isCoverMissing) {
            this.drawLogo(context, centerX, centerY, radius, this.reduceMotion ? 0 : bass);
        } else {
            this.drawCover(context, centerX, centerY, radius);
        }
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

    private drawWaves(
        context: CanvasRenderingContext2D,
        width: number,
        height: number,
        inset: number,
        colors: string[],
        mids: number,
        bass: number,
    ): void {
        context.globalAlpha = 0.16;

        for (let wave: number = 0; wave < 3; wave++) {
            context.fillStyle = colors[wave % colors.length];
            context.beginPath();
            context.moveTo(0, height);

            const base: number = (height - inset) * (0.9 - wave * 0.06);
            const amplitude: number = height * (0.015 + mids * 0.07 + bass * 0.04);

            for (let x: number = 0; x <= width + 12; x += 12) {
                context.lineTo(x, base - Math.sin((x / width) * (7 + wave * 2) + this.phase * (1 + wave * 0.4) + wave * 2) * amplitude);
            }

            context.lineTo(width, height);
            context.fill();
        }

        context.globalAlpha = 1;
    }

    // Mirrored around the vertical axis: bass at the top, highs at the bottom
    private drawRing(context: CanvasRenderingContext2D, x: number, y: number, radius: number, colors: string[]): void {
        const bars: number = this.bands.length * 2;
        context.lineCap = 'round';
        context.lineWidth = Math.max(2, ((Math.PI * 2 * radius) / bars) * 0.5);

        for (let i: number = 0; i < bars; i++) {
            const band: number = i < this.bands.length ? i : bars - 1 - i;
            const angle: number = ((i + 0.5) / bars) * Math.PI * 2 - Math.PI / 2;
            const from: number = radius + 10;
            const to: number = from + 2 + Math.pow(this.bands[band], 1.6) * radius * 0.75;

            context.strokeStyle = colors[Math.floor((band / this.bands.length) * colors.length)];
            context.beginPath();
            context.moveTo(x + Math.cos(angle) * from, y + Math.sin(angle) * from);
            context.lineTo(x + Math.cos(angle) * to, y + Math.sin(angle) * to);
            context.stroke();
        }
    }

    private drawSparks(
        context: CanvasRenderingContext2D,
        x: number,
        y: number,
        radius: number,
        colors: string[],
        highs: number,
        elapsed: number,
        isPaused: boolean,
    ): void {
        if (!isPaused && !this.reduceMotion && this.sparks.length < 120 && Math.random() < highs * elapsed * 90) {
            this.sparks.push({
                angle: Math.random() * Math.PI * 2,
                distance: radius * 1.3,
                life: 1,
                color: colors[Math.floor(Math.random() * colors.length)],
            });
        }

        for (const spark of this.sparks) {
            spark.distance += radius * 0.7 * elapsed;
            spark.life -= elapsed * 0.7;

            context.globalAlpha = Math.max(0, spark.life);
            context.fillStyle = spark.color;
            context.beginPath();
            context.arc(x + Math.cos(spark.angle) * spark.distance, y + Math.sin(spark.angle) * spark.distance, 2, 0, Math.PI * 2);
            context.fill();
        }

        this.sparks = this.sparks.filter((spark: Spark) => spark.life > 0);
        context.globalAlpha = 1;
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

        // The logo takes 60% of the circle and beats more strongly than the circle itself
        const scale: number = ((radius * 1.2) / 256) * (1 + bass * 0.2);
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
