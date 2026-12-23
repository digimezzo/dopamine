import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PlainLyricsComponent } from './plain-lyrics.component';
import { LyricsModel } from '../../../../../services/lyrics/lyrics-model';
import { LyricsSourceType } from '../../../../../common/api/lyrics/lyrics-source-type';
import { MockCreator } from '../../../../../testing/mock-creator';
import { SettingsBase } from '../../../../../common/settings/settings.base';
import { SettingsMock } from '../../../../../testing/settings-mock';

describe('PlainLyricsComponent', () => {
    let component: PlainLyricsComponent;
    let fixture: ComponentFixture<PlainLyricsComponent>;
    let settingsMock: SettingsMock;

    beforeEach(() => {
        settingsMock = new SettingsMock();

        TestBed.configureTestingModule({
            declarations: [PlainLyricsComponent],
            providers: [{ provide: SettingsBase, useValue: settingsMock }],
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
        expect(lyricsElement.textContent?.trim()).toEqual('line one\nline two');
    });

    it('should use explicit alignment input or fall back to settings alignment', () => {
        settingsMock.miniPlayerLyricsAlignment = 'left';
        expect(component.currentAlignment).toEqual('left');

        component.alignment = 'right';
        expect(component.currentAlignment).toEqual('right');
    });
});
