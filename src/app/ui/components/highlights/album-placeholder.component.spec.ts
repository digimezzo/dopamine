import { CommonModule } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Mock } from 'typemoq';
import { ApplicationPaths } from '../../../common/application/application-paths';
import { AlbumData } from '../../../data/entities/album-data';
import { AlbumModel } from '../../../services/album/album-model';
import { TranslatorServiceBase } from '../../../services/translator/translator.service.base';
import { AlbumPlaceholderComponent } from './album-placeholder.component';

describe('AlbumPlaceholderComponent', () => {
    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [CommonModule],
            declarations: [AlbumPlaceholderComponent],
        }).compileComponents();
    });

    it('shows the logo for a vacant slot without a play count', () => {
        const fixture = TestBed.createComponent(AlbumPlaceholderComponent);
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelector('svg')).not.toBeNull();
        expect(fixture.nativeElement.querySelector('.play-count-overlay')).toBeNull();
    });

    it('keeps an album without artwork playable and replaces its logo when artwork arrives', () => {
        const data = new AlbumData();
        data.playCount = 4;
        const paths = Mock.ofType<ApplicationPaths>();
        paths.setup((x) => x.coverArtFullPath('cover')).returns(() => 'cover.jpg');
        const album = new AlbumModel(data, Mock.ofType<TranslatorServiceBase>().object, paths.object);
        const fixture = TestBed.createComponent(AlbumPlaceholderComponent);
        const clicked = jest.fn();
        fixture.componentInstance.albumClick.subscribe(clicked);
        fixture.componentInstance.album = album;
        fixture.detectChanges();

        const tile = fixture.nativeElement.querySelector('.square');
        expect(tile.querySelector('svg')).not.toBeNull();
        expect(tile.querySelector('img')).toBeNull();
        expect(tile.querySelector('.play-count-overlay span').textContent).toBe('4');
        tile.click();
        expect(clicked).toHaveBeenCalledWith(album);

        album.artworkId = 'cover';
        fixture.detectChanges();
        expect(tile.querySelector('svg')).toBeNull();
        expect(tile.querySelector('img').src).toBe('file:///cover.jpg');
    });
});
