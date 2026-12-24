import { Injectable } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { Logger } from '../../common/logger';
import { SettingsBase } from '../../common/settings/settings.base';
import { AudioOutputDeviceModel } from './audio-output-device.model';

@Injectable({ providedIn: 'root' })
export class AudioOutputDeviceService {
    private usedDeviceRemoved: Subject<void> = new Subject();
    private _usedDeviceGroupId: string | undefined;

    public constructor(
        private settings: SettingsBase,
        private logger: Logger,
    ) {
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
        navigator.mediaDevices?.addEventListener('devicechange', () => void this.checkUsedDeviceAsync());
        void this.checkUsedDeviceAsync();
    }

    public usedDeviceRemoved$: Observable<void> = this.usedDeviceRemoved.asObservable();

    public async getAudioOutputDevicesAsync(): Promise<AudioOutputDeviceModel[]> {
        try {
            // Device labels are only populated once media permissions have been granted. Electron
            // apps are trusted by default, so labels are typically available without extra prompts.
            const devices: MediaDeviceInfo[] = await navigator.mediaDevices.enumerateDevices();

            // Chromium adds synthetic 'default'/'communications' pseudo-devices that duplicate our own "system default" option.
            return devices
                .filter((device) => device.kind === 'audiooutput' && device.deviceId !== 'default' && device.deviceId !== 'communications')
                .map((device) => new AudioOutputDeviceModel(device.deviceId, device.label || device.deviceId));
        } catch (e: unknown) {
            this.logger.error(e, 'Could not get audio output devices', 'AudioOutputDeviceService', 'getAudioOutputDevicesAsync');

            return [];
        }
    }

    private async checkUsedDeviceAsync(): Promise<void> {
        let devices: MediaDeviceInfo[];

        try {
            devices = (await navigator.mediaDevices.enumerateDevices()).filter((device) => device.kind === 'audiooutput');
        } catch (e: unknown) {
            this.logger.error(e, 'Could not check the used audio output device', 'AudioOutputDeviceService', 'checkUsedDeviceAsync');

            return;
        }

        // The 'default' pseudo-device has the same group as the real device. On Linux it doesn't, so nothing is found there. WirePlumber 0.5.11 and later pauses media players itself.
        const realDevices: MediaDeviceInfo[] = devices.filter((x) => x.deviceId !== 'default' && x.deviceId !== 'communications');
        const usedDevice: MediaDeviceInfo | undefined =
            realDevices.find((x) => x.deviceId === this.settings.preferredAudioOutputDeviceId) ??
            devices.find((x) => x.deviceId === 'default');
        const usedGroupId: string | undefined = realDevices.find((x) => x.groupId === usedDevice?.groupId)?.groupId;

        if (this._usedDeviceGroupId != undefined && !realDevices.some((x) => x.groupId === this._usedDeviceGroupId)) {
            this._usedDeviceGroupId = usedGroupId;
            this.usedDeviceRemoved.next();

            return;
        }

        // The default device may change just before the old one is reported as removed. The delay makes sure that we still know the old one then.
        setTimeout(() => (this._usedDeviceGroupId = usedGroupId), 1000);
    }
}
