import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PlainLyricsComponent } from './plain-lyrics.component';
import { LyricsModel } from '../../../../../services/lyrics/lyrics-model';
import { LyricsSourceType } from '../../../../../common/api/lyrics/lyrics-source-type';
import { MockCreator } from '../../../../../testing/mock-creator';

describe('PlainLyricsComponent', () => {
    let component: PlainLyricsComponent;
    let fixture: ComponentFixture<PlainLyricsComponent>;

    beforeEach(() => {
        TestBed.configureTestingModule({
            declarations: [PlainLyricsComponent],
        });

        fixture = TestBed.createComponent(PlainLyricsComponent);
        component = fixture.componentInstance;
    });

    it('should create', () => {
        fixture.detectChanges();

        expect(component).toBeTruthy();
    });

    it('should convert the configured lyrics font size to vmin', () => {
        const track = MockCreator.createTrackModel('path', 'title', ';artist;');
        component.lyrics = LyricsModel.plain(track, 'source', LyricsSourceType.online, 'line one\nline two');
        component.fontSize = 2;

        fixture.detectChanges();

        const lyricsElement: HTMLDivElement = fixture.nativeElement.querySelector('.app-plain-lyrics');

        expect(component.fontSizeInVmin).toEqual('3vmin');
        expect(component.resolvedFontSize).toEqual('3vmin');
        expect(lyricsElement.textContent?.trim()).toEqual('line one\nline two');
    });

    it('should apply minimum pixel font size when minFontSizePx is configured', () => {
        component.fontSize = 1.4;
        component.minFontSizePx = 13;

        expect(component.resolvedFontSize).toEqual('max(13px, 2.1vmin)');
    });

    it('should default alignment to left and respect explicit alignment input', () => {
        expect(component.currentAlignment).toEqual('left');

        component.alignment = 'right';
        expect(component.currentAlignment).toEqual('right');
    });
});
