import { animate, state, style, transition, trigger } from '@angular/animations';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';
import { DocumentProxy } from '../../../common/io/document-proxy';
import { NotificationData } from '../../../services/notification/notification-data';
import { NotificationServiceBase } from '../../../services/notification/notification.service.base';

@Component({
    selector: 'app-notification-bar',
    templateUrl: './notification-bar.component.html',
    styleUrls: ['./notification-bar.component.scss'],
    animations: [
        trigger('expandCollapse', [
            state('collapsed', style({ height: '0', overflow: 'hidden' })),
            state('expanded', style({ height: '30px' })),
            transition('collapsed => expanded', animate('150ms ease-in')),
            transition('expanded => collapsed', animate('150ms ease-out')),
        ]),
    ],
    standalone: false
})
export class NotificationBarComponent implements OnInit, OnDestroy {
    private subscription: Subscription = new Subscription();

    public constructor(
        private notificationService: NotificationServiceBase,
        private documentProxy: DocumentProxy,
    ) {}

    public notificationData: NotificationData | undefined = undefined;

    public ngOnInit(): void {
        this.subscription.add(
            this.notificationService.showNotification$.subscribe((notificationData: NotificationData) => {
                this.showNotification(notificationData);
            }),
        );

        this.subscription.add(
            this.notificationService.dismissNotification$.subscribe(() => {
                this.dismissNotification();
            }),
        );

        if (this.notificationService.hasNotificationData) {
            this.showNotification(this.notificationService.notificationData!);
        }
    }

    public ngOnDestroy(): void {
        this.subscription.unsubscribe();

        // The notification can be dismissed while no notification bar exists, so don't leave its space reserved.
        this.documentProxy.getDocumentElement().style.setProperty('--notification-bar-correction', '0px');
    }

    public isExpanded = false;

    public dismiss(): void {
        this.notificationService.dismiss();
    }

    private showNotification(notificationData: NotificationData): void {
        this.notificationData = notificationData;
        const element: HTMLElement = this.documentProxy.getDocumentElement();
        element.style.setProperty('--notification-bar-correction', '30px');
        this.isExpanded = true;
        this.animateLayoutTransition();
    }

    private dismissNotification(): void {
        const element: HTMLElement = this.documentProxy.getDocumentElement();
        element.style.setProperty('--notification-bar-correction', '0px');
        this.isExpanded = false;
        this.animateLayoutTransition();
    }

    // Temporarily enables the layout height transition (scoped via CSS class) and keeps cdk-virtual-scroll-viewport
    // sizes in sync while it runs (see CdkVirtualScrollViewportPatchDirective). Scoping to this window avoids adding
    // a permanent transition that would also delay real window resizes.
    private animateLayoutTransition(): void {
        const animationDurationMilliseconds = 200;
        const element: HTMLElement = this.documentProxy.getDocumentElement();
        const startTime: number = performance.now();

        element.classList.add('notification-bar-animating');

        const pulse = (): void => {
            window.dispatchEvent(new Event('resize'));

            if (performance.now() - startTime < animationDurationMilliseconds) {
                requestAnimationFrame(pulse);
            } else {
                element.classList.remove('notification-bar-animating');
            }
        };

        requestAnimationFrame(pulse);
    }
}
