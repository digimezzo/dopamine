import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { IMock, Mock, Times } from 'typemoq';
import { ContactInformation } from '../../../../common/application/contact-information';
import { DesktopBase } from '../../../../common/io/desktop.base';
import { WelcomeDonateComponent } from './welcome-donate.component';

describe('WelcomeDonateComponent', () => {
    it('opens the donation page when the donate button is clicked', () => {
        const desktopMock: IMock<DesktopBase> = Mock.ofType<DesktopBase>();
        TestBed.configureTestingModule({
            declarations: [WelcomeDonateComponent],
            imports: [TranslateModule.forRoot()],
            providers: [{ provide: DesktopBase, useValue: desktopMock.object }],
            schemas: [NO_ERRORS_SCHEMA],
        });
        const fixture = TestBed.createComponent(WelcomeDonateComponent);
        fixture.detectChanges();

        fixture.nativeElement.querySelector('app-icon-text-button').click();

        desktopMock.verify((desktop) => desktop.openLinkAsync(ContactInformation.donateUrl), Times.once());
    });
});
