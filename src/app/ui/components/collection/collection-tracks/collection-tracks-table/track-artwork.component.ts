import { OverlayModule, ScrollStrategyOptions } from '@angular/cdk/overlay';
import { ChangeDetectionStrategy, Component, Input, OnDestroy, inject, signal } from '@angular/core';
import { TrackModel } from '../../../../../services/track/track-model';
import { TrackArtworkService } from './track-artwork.service';

@Component({
    selector: 'app-track-artwork',
    standalone: true,
    imports: [OverlayModule],
    templateUrl: './track-artwork.component.html',
    styleUrls: ['./track-artwork.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { 'aria-hidden': 'true' },
})
export class TrackArtworkComponent implements OnDestroy {
    public readonly closeOnScroll = inject(ScrollStrategyOptions).close();
    public readonly url = signal('');
    public readonly preview = signal(false);
    private generation = 0;
    private timer?: ReturnType<typeof setTimeout>;

    public constructor(private artwork: TrackArtworkService) {}

    @Input({ required: true })
    public set track(value: TrackModel) {
        this.reset();
        const generation = this.generation;
        const isCurrent = (): boolean => generation === this.generation;
        this.timer = setTimeout(async () => {
            const url = await this.artwork.loadAsync(value, isCurrent);
            if (isCurrent()) {
                this.url.set(url);
            }
        }, 75);
    }

    public ngOnDestroy(): void {
        this.reset();
    }

    private reset(): void {
        clearTimeout(this.timer);
        this.generation++;
        this.preview.set(false);
        this.url.set('');
    }
}
