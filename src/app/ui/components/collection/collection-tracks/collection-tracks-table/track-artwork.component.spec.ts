import { OverlayContainer } from '@angular/cdk/overlay';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Constants } from '../../../../../common/application/constants';
import { MetadataService } from '../../../../../services/metadata/metadata.service';
import { TrackModel } from '../../../../../services/track/track-model';
import { TrackArtworkComponent } from './track-artwork.component';
import { TrackArtworkService } from './track-artwork.service';

describe('Track artwork', () => {
    const first = { path: 'one.flac', title: 'Title' } as TrackModel;
    const second = { path: 'two.flac', title: 'Title' } as TrackModel;
    const createAlbumImageUrlAsync = jest.fn();
    let service: TrackArtworkService;
    let fixture: ComponentFixture<TrackArtworkComponent>;
    let component: TrackArtworkComponent;

    beforeEach(() => {
        jest.useFakeTimers();
        createAlbumImageUrlAsync.mockReset();
        TestBed.configureTestingModule({
            imports: [TrackArtworkComponent],
            providers: [TrackArtworkService, { provide: MetadataService, useValue: { createAlbumImageUrlAsync } }],
        });
        service = TestBed.inject(TrackArtworkService);
        fixture = TestBed.createComponent(TrackArtworkComponent);
        component = fixture.componentInstance;
    });

    afterEach(() => {
        fixture.destroy();
        jest.useRealTimers();
    });

    it('reuses a track image and distinguishes tracks with the same title', async () => {
        createAlbumImageUrlAsync.mockResolvedValueOnce('first').mockResolvedValueOnce('second');
        expect(await service.loadAsync(first, () => true)).toBe('first');
        expect(await service.loadAsync(first, () => true)).toBe('first');
        expect(await service.loadAsync(second, () => true)).toBe('second');
        expect(createAlbumImageUrlAsync).toHaveBeenCalledTimes(2);
        expect(createAlbumImageUrlAsync).toHaveBeenCalledWith(first, 180);
    });

    it('keeps the placeholder if artwork is missing or reading fails', async () => {
        createAlbumImageUrlAsync.mockResolvedValueOnce(Constants.emptyImage).mockRejectedValueOnce(new Error());
        expect(await service.loadAsync(first, () => true)).toBe('');
        expect(await service.loadAsync(second, () => true)).toBe('');
    });

    it('closes the preview and ignores late results after a virtual row is recycled', async () => {
        let finish!: (url: string) => void;
        createAlbumImageUrlAsync.mockReturnValueOnce(new Promise<string>((resolve) => (finish = resolve))).mockResolvedValueOnce('second');
        component.track = first;
        await jest.advanceTimersByTimeAsync(80);
        component.preview.set(true);
        component.track = second;
        expect(component.preview()).toBe(false);
        await jest.advanceTimersByTimeAsync(80);
        expect(component.url()).toBe('second');
        finish('first');
        await jest.advanceTimersByTimeAsync(1);
        expect(component.url()).toBe('second');
    });

    it('shows a preview on hover, closes it on scroll and falls back when an image fails', async () => {
        createAlbumImageUrlAsync.mockResolvedValue('art.jpg');
        fixture.componentRef.setInput('track', first);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.la-music')).not.toBeNull();
        await jest.advanceTimersByTimeAsync(80);
        fixture.detectChanges();

        const image: HTMLImageElement = fixture.nativeElement.querySelector('img');
        const overlay = TestBed.inject(OverlayContainer).getContainerElement();
        image.dispatchEvent(new Event('mouseenter'));
        fixture.detectChanges();
        expect(overlay.querySelector('img')?.getAttribute('src')).toBe('art.jpg');

        document.dispatchEvent(new Event('scroll'));
        fixture.detectChanges();
        expect(overlay.querySelector('img')).toBeNull();

        image.dispatchEvent(new Event('mouseenter'));
        fixture.detectChanges();
        expect(overlay.querySelector('img')).not.toBeNull();
        image.dispatchEvent(new Event('error'));
        fixture.detectChanges();
        expect(overlay.querySelector('img')).toBeNull();
        expect(fixture.nativeElement.querySelector('.la-music')).not.toBeNull();
    });

    it('limits concurrent reads and skips queued work for discarded tracks', async () => {
        createAlbumImageUrlAsync.mockResolvedValue('art');
        const requests = [
            service.loadAsync(first, () => true),
            service.loadAsync(second, () => true),
            service.loadAsync({} as TrackModel, () => false),
        ];
        expect(createAlbumImageUrlAsync).toHaveBeenCalledTimes(2);
        expect(await Promise.all(requests)).toEqual(['art', 'art', '']);
        expect(createAlbumImageUrlAsync).toHaveBeenCalledTimes(2);
    });

    it('never reads metadata for a row removed while scrolling', async () => {
        component.track = first;
        fixture.destroy();
        await jest.advanceTimersByTimeAsync(80);
        expect(createAlbumImageUrlAsync).not.toHaveBeenCalled();
    });
});
