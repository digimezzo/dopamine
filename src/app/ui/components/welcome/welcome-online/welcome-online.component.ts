import { Component } from '@angular/core';
import { SettingsBase } from '../../../../common/settings/settings.base';
import { UpdateServiceBase } from '../../../../services/update/update.service.base';

@Component({
    selector: 'app-welcome-online',
    host: { style: 'display: block; width: 100%;' },
    templateUrl: './welcome-online.component.html',
    styleUrls: ['./welcome-online.component.scss'],
    standalone: false
})
export class WelcomeOnlineComponent {
    public constructor(private updateService: UpdateServiceBase,public settings: SettingsBase) {}

    public get checkForUpdates(): boolean {
        return this.settings.checkForUpdates;
    }

    public set checkForUpdates(v: boolean) {
        this.settings.checkForUpdates = v;

        if (v) {
            void this.updateService.checkForUpdatesAsync();
        }
    }
}
