import { IMock, Mock, Times } from 'typemoq';
import { WelcomeComponent } from './welcome.component';
import { NavigationServiceBase } from '../../../services/navigation/navigation.service.base';
import { AppearanceServiceBase } from '../../../services/appearance/appearance.service.base';
import { WelcomeServiceBase } from '../../../services/welcome/welcome.service.base';
import { WelcomeGreetingComponent } from './welcome-greeting/welcome-greeting.component';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { WelcomeNavigationButtonsComponent } from './welcome-navigation-buttons/welcome-navigation-buttons';
import { SettingsBase } from '../../../common/settings/settings.base';
import { SettingsMock } from '../../../testing/settings-mock';
import { WelcomeService } from '../../../services/welcome/welcome.service';

describe('WelcomeComponent', () => {
    let appearanceServiceMock: IMock<AppearanceServiceBase>;
    let welcomeServiceMock: IMock<WelcomeServiceBase>;

    let component: WelcomeComponent;

    beforeEach(() => {
        appearanceServiceMock = Mock.ofType<AppearanceServiceBase>();
        welcomeServiceMock = Mock.ofType<WelcomeServiceBase>();

        component = new WelcomeComponent(appearanceServiceMock.object, welcomeServiceMock.object);
    });

    describe('constructor', () => {
        it('should create', () => {
            // Arrange

            // Act

            // Assert
            expect(component).toBeDefined();
        });

        it('should have 7 pages', () => {
            // Arrange

            // Act

            // Assert
            expect(component.totalPages).toEqual(7);
        });
    });

    describe('isLoaded', () => {
        it('should return isLoaded from WelcomeService', () => {
            // Arrange
            welcomeServiceMock.setup((x) => x.isLoaded).returns(() => true);

            // Act, Assert
            expect(component.isLoaded).toBeTruthy();
        });
    });

    describe('currentPage', () => {
        it('should get page', () => {
            // Arrange
            component.page = 6;

            // Act, Assert
            expect(component.currentPage).toEqual(6);
        });

        it('should set page', () => {
            // Arrange
            component.page = 6;

            // Act
            component.currentPage = 5;

            // Assert
            expect(component.currentPage).toEqual(5);
        });
    });

    it('shows the donation step between online settings and the final step in both directions', () => {
        TestBed.configureTestingModule({
            declarations: [WelcomeComponent],
            imports: [NoopAnimationsModule],
            providers: [
                { provide: AppearanceServiceBase, useValue: appearanceServiceMock.object },
                { provide: WelcomeServiceBase, useValue: welcomeServiceMock.object },
            ],
            schemas: [NO_ERRORS_SCHEMA],
        });
        const fixture = TestBed.createComponent(WelcomeComponent);

        fixture.componentInstance.setPage(4);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('app-welcome-online')).not.toBeNull();

        fixture.componentInstance.setPage(5);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('app-welcome-donate')).not.toBeNull();
        expect(fixture.nativeElement.querySelector('app-welcome-done')).toBeNull();

        fixture.componentInstance.setPage(6);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('app-welcome-done')).not.toBeNull();

        fixture.componentInstance.setPage(5);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('app-welcome-donate')).not.toBeNull();
        expect(fixture.nativeElement.querySelector('app-welcome-done')).toBeNull();
    });

    it('uses the navigation direction to select the page entrance animation', () => {
        const navigationServiceMock = Mock.ofType<NavigationServiceBase>();
        const welcomeService = new WelcomeService();
        welcomeService.isLoaded = false;
        TestBed.configureTestingModule({
            declarations: [WelcomeComponent, WelcomeNavigationButtonsComponent],
            imports: [NoopAnimationsModule],
            providers: [
                { provide: AppearanceServiceBase, useValue: appearanceServiceMock.object },
                { provide: WelcomeServiceBase, useValue: welcomeService },
                { provide: NavigationServiceBase, useValue: navigationServiceMock.object },
                { provide: SettingsBase, useValue: new SettingsMock() },
            ],
            schemas: [NO_ERRORS_SCHEMA],
        });
        const fixture = TestBed.createComponent(WelcomeComponent);
        fixture.detectChanges();

        fixture.nativeElement.querySelector('app-big-icon-button[icon="las la-angle-right"]').click();
        fixture.detectChanges();
        expect(fixture.componentInstance.currentPage).toBe(1);
        expect(fixture.componentInstance.leftToRight(1)).toBe(true);
        expect(fixture.componentInstance.rightToLeft(1)).toBe(false);

        fixture.nativeElement.querySelector('app-big-icon-button[icon="las la-angle-right"]').click();
        fixture.detectChanges();
        fixture.nativeElement.querySelector('app-big-icon-button[icon="las la-angle-left"]').click();
        fixture.detectChanges();
        expect(fixture.componentInstance.currentPage).toBe(1);
        expect(fixture.componentInstance.leftToRight(1)).toBe(false);
        expect(fixture.componentInstance.rightToLeft(1)).toBe(true);
    });
});
