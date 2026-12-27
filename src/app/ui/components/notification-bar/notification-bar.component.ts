import { animate, state, style, transition, trigger } from '@angular/animations';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';
import { NotificationData } from '../../../services/notification/notification-data';
import { NotificationServiceBase } from '../../../services/notification/notification.service.base';

@Component({
    selector: 'app-notification-bar',
    templateUrl: './notification-bar.component.html',
    styleUrls: ['./notification-bar.component.scss'],
    animations: [
        trigger('expandCollapse', [
            state('collapsed', style({ opacity: 0, transform: 'translateY(8px)', visibility: 'hidden' })),
            state('expanded', style({ opacity: 1, transform: 'translateY(0)', visibility: 'visible' })),
            transition('collapsed => expanded', animate('150ms ease-in')),
            transition('expanded => collapsed', animate('150ms ease-out')),
        ]),
    ],
    standalone: false
})
export class NotificationBarComponent implements OnInit, OnDestroy {
    private subscription: Subscription = new Subscription();

    public constructor(private notificationService: NotificationServiceBase) {}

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
    }

    public isExpanded = false;

    public dismiss(): void {
        this.notificationService.dismiss();
    }

    private showNotification(notificationData: NotificationData): void {
        this.notificationData = notificationData;
        this.isExpanded = true;
    }

    private dismissNotification(): void {
        this.isExpanded = false;
    }
}
