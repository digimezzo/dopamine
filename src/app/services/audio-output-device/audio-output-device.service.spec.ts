import { Mock } from 'typemoq';
import { Logger } from '../../common/logger';
import { SettingsMock } from '../../testing/settings-mock';
import { AudioOutputDeviceService } from './audio-output-device.service';

describe('AudioOutputDeviceService', () => {
    const headphones = { kind: 'audiooutput', deviceId: 'id1', groupId: 'headphones' };
    const speakers = { kind: 'audiooutput', deviceId: 'id2', groupId: 'speakers' };
    const microphone = { kind: 'audioinput', deviceId: 'id3', groupId: 'headphones' };

    let settingsMock: any;
    let devices: object[];
    let deviceChangeListener: () => void;
    let numberOfRemovals: number;

    beforeEach(() => {
        jest.useFakeTimers();
        settingsMock = new SettingsMock();
        numberOfRemovals = 0;

        Object.defineProperty(navigator, 'mediaDevices', {
            configurable: true,
            value: {
                enumerateDevices: () => Promise.resolve(devices),
                addEventListener: (_: string, listener: () => void) => (deviceChangeListener = listener),
            },
        });
    });

    afterEach(() => {
        jest.useRealTimers();
        delete (navigator as any).mediaDevices;
    });

    function withDefault(groupId: string, ...realDevices: object[]): object[] {
        return [{ kind: 'audiooutput', deviceId: 'default', groupId }, ...realDevices];
    }

    async function startAsync(initialDevices: object[]): Promise<void> {
        devices = initialDevices;
        const service = new AudioOutputDeviceService(settingsMock, Mock.ofType<Logger>().object);
        service.usedDeviceRemoved$.subscribe(() => numberOfRemovals++);
        await jest.advanceTimersByTimeAsync(1000);
    }

    async function changeDevicesAsync(newDevices: object[], waitMilliseconds: number = 1000): Promise<void> {
        devices = newDevices;
        deviceChangeListener();
        await jest.advanceTimersByTimeAsync(waitMilliseconds);
    }

    it('should report once that the default device is removed', async () => {
        await startAsync(withDefault('headphones', headphones, speakers));

        await changeDevicesAsync(withDefault('speakers', speakers, microphone));
        await changeDevicesAsync(withDefault('speakers', speakers));

        expect(numberOfRemovals).toEqual(1);
    });

    it('should report the removed device when the default device changes just before', async () => {
        await startAsync(withDefault('headphones', headphones, speakers));

        await changeDevicesAsync(withDefault('speakers', headphones, speakers), 50);
        await changeDevicesAsync(withDefault('speakers', speakers));

        expect(numberOfRemovals).toEqual(1);
    });

    it('should report a removed device that was connected later', async () => {
        await startAsync(withDefault('speakers', speakers));

        await changeDevicesAsync(withDefault('headphones', headphones, speakers));
        await changeDevicesAsync(withDefault('speakers', speakers));

        expect(numberOfRemovals).toEqual(1);
    });

    it('should ignore devices that are not used', async () => {
        await startAsync(withDefault('headphones', headphones, speakers));

        await changeDevicesAsync(withDefault('headphones', headphones));
        await changeDevicesAsync(withDefault('headphones', headphones, speakers));
        await changeDevicesAsync(withDefault('speakers', headphones, speakers));
        await changeDevicesAsync(withDefault('speakers', speakers));

        expect(numberOfRemovals).toEqual(0);
    });

    it('should only watch the preferred device when it is set', async () => {
        settingsMock.preferredAudioOutputDeviceId = 'id1';
        await startAsync(withDefault('speakers', headphones, speakers));

        await changeDevicesAsync(withDefault('headphones', headphones));
        expect(numberOfRemovals).toEqual(0);

        await changeDevicesAsync(withDefault('speakers', speakers));
        expect(numberOfRemovals).toEqual(1);
    });

    it('should not report anything when the default device is unknown, as on Linux', async () => {
        await startAsync(withDefault('default', headphones, speakers));

        await changeDevicesAsync(withDefault('default', speakers));

        expect(numberOfRemovals).toEqual(0);
    });
});
