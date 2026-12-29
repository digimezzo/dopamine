import { Component, OnInit, ViewEncapsulation } from '@angular/core';
import { TrayServiceBase } from '../../../../services/tray/tray.service.base';
import { MediaSessionService } from '../../../../services/media-session/media-session.service';
import { DockService } from '../../../../services/dock/dock.service';
import { SettingsBase } from '../../../../common/settings/settings.base';
import { CollectionUtils } from '../../../../common/utils/collections-utils';
import { DialogServiceBase } from '../../../../services/dialog/dialog.service.base';
import { StringUtils } from '../../../../common/utils/string-utils';
import { TranslatorServiceBase } from '../../../../services/translator/translator.service.base';
import { Logger } from '../../../../common/logger';
import { AudioOutputDeviceService } from '../../../../services/audio-output-device/audio-output-device.service';
import { AudioOutputDeviceModel } from '../../../../services/audio-output-device/audio-output-device.model';
import { PlaybackService } from '../../../../services/playback/playback.service';
import { RadioStation } from '../../../../data/entities/radio-station';
import { PlaybackCoordinator } from '../../../../services/playback/playback-coordinator';
import { MetadataService } from '../../../../services/metadata/metadata.service';

@Component({
    selector: 'app-behavior-settings',
    host: { style: 'display: block; width: 100%;' },
    templateUrl: './behavior-settings.component.html',
    styleUrls: ['./behavior-settings.component.scss'],
    encapsulation: ViewEncapsulation.None,
    standalone: false,
})
export class BehaviorSettingsComponent implements OnInit {
    public constructor(
        public trayService: TrayServiceBase,
        public mediaSessionService: MediaSessionService,
        public dockService: DockService,
        private dialogService: DialogServiceBase,
        private translatorService: TranslatorServiceBase,
        public settings: SettingsBase,
        private logger: Logger,
        private audioOutputDeviceService: AudioOutputDeviceService,
        private playbackService: PlaybackService,
        private playbackCoordinator: PlaybackCoordinator,
        private metadataService: MetadataService,
    ) {}

    public ngOnInit(): void {
        this.artistSplitSeparators = CollectionUtils.fromString(this.settings.artistSplitSeparators);
        this.artistSplitExceptions = CollectionUtils.fromString(this.settings.artistSplitExceptions);
        this.loadAudioOutputDevicesAsync();
        this.sortPrefixes = CollectionUtils.fromString(this.settings.sortPrefixes);
    }

    public artistSplitSeparators: string[] = [];
    public artistSplitExceptions: string[] = [];
    public sortPrefixes: string[] = [];
    public replayGainModes: string[] = ['track', 'album'];
    public audioOutputDevices: AudioOutputDeviceModel[] = [];

    public isWritingRatings: boolean = false;

    // Temporary way to play a station, until the Streaming page exists (step 8 of docs/streaming-plan.md)
    public radioUrl: string = '';

    public get radioStatus(): string {
        return this.playbackCoordinator.radioStatus;
    }

    public async playRadioUrlAsync(): Promise<void> {
        const url: string = this.radioUrl.trim();

        if (url !== '') {
            await this.playbackCoordinator.playStationAsync(new RadioStation(url, url));
        }
    }

    public stopRadio(): void {
        this.playbackCoordinator.stopStation();
    }

    public get skipUnlovedTracks(): boolean {
        return this.settings.skipUnlovedTracks;
    }

    public set skipUnlovedTracks(v: boolean) {
        this.settings.skipUnlovedTracks = v;
        this.playbackService.updatePreloadedTrack();
    }

    public async writeAllRatingsAsync(): Promise<void> {
        if (this.isWritingRatings) {
            return;
        }

        const title: string = await this.translatorService.getAsync('write-all-ratings');
        const text: string = await this.translatorService.getAsync('confirm-write-all-ratings');
        const userHasConfirmed: boolean = await this.dialogService.showConfirmationDialogAsync(title, text);

        // Checked again, because a second click can happen before the dialog opens
        if (!userHasConfirmed || this.isWritingRatings) {
            return;
        }

        this.isWritingRatings = true;

        try {
            const result = await this.metadataService.writeAllRatingsToFilesAsync();
            const message: string = await this.translatorService.getAsync('ratings-written-to-files', result);
            this.dialogService.showInfoDialog(message);
        } finally {
            this.isWritingRatings = false;
        }
    }

    public async loadAudioOutputDevicesAsync(): Promise<void> {
        this.audioOutputDevices = await this.audioOutputDeviceService.getAudioOutputDevicesAsync();
    }

    public async onAudioOutputDeviceChangeAsync(deviceId: string): Promise<void> {
        this.settings.preferredAudioOutputDeviceId = deviceId;
        await this.playbackCoordinator.setAudioOutputDeviceAsync(deviceId);
    }

    public onGaplessPlaybackChange(isEnabled: boolean): void {
        this.settings.useGaplessPlayback = isEnabled;

        if (isEnabled) {
            this.settings.useCrossfade = false;
        }
    }

    public onCrossfadeChange(isEnabled: boolean): void {
        this.settings.useCrossfade = isEnabled;

        if (isEnabled) {
            this.settings.useGaplessPlayback = false;
        }
    }

    public async addSortPrefixAsync(): Promise<void> {
        const dialogTitle: string = await this.translatorService.getAsync('add-prefix');
        const newPrefix: string = await this.dialogService.showInputDialogAsync(dialogTitle, '', '', ['[', ']']);

        if (StringUtils.isNullOrWhiteSpace(newPrefix)) {
            return;
        }

        const prefix = newPrefix.trim();
        if (CollectionUtils.includesIgnoreCase(this.sortPrefixes, prefix)) {
            return;
        }

        try {
            const prefixes = [...this.sortPrefixes, prefix];
            this.settings.sortPrefixes = CollectionUtils.toString(prefixes);
            this.sortPrefixes = prefixes;
        } catch (error: unknown) {
            this.logger.error(error, `Could not add sort prefix "${prefix}"`, 'BehaviorSettingsComponent', 'addSortPrefixAsync');
            const errorText: string = await this.translatorService.getAsync('add-prefix-error');
            this.dialogService.showErrorDialog(errorText);
        }
    }

    public async removeSortPrefixAsync(prefix: string): Promise<void> {
        const dialogTitle: string = await this.translatorService.getAsync('remove-prefix');
        const dialogText: string = await this.translatorService.getAsync('confirm-remove-prefix', { prefix });
        const userHasConfirmed: boolean = await this.dialogService.showConfirmationDialogAsync(dialogTitle, dialogText);

        if (!userHasConfirmed) {
            return;
        }

        try {
            const prefixes = this.sortPrefixes.filter((value) => value !== prefix);
            this.settings.sortPrefixes = CollectionUtils.toString(prefixes);
            this.sortPrefixes = prefixes;
        } catch (error: unknown) {
            this.logger.error(error, 'Could not remove sort prefix', 'BehaviorSettingsComponent', 'removeSortPrefixAsync');
            const errorText: string = await this.translatorService.getAsync('remove-prefix-error');
            this.dialogService.showErrorDialog(errorText);
        }
    }

    public async addSplitSeparatorAsync(): Promise<void> {
        const dialogTitle: string = await this.translatorService.getAsync('add-symbol');
        const newSplitSeparator: string = await this.dialogService.showInputDialogAsync(dialogTitle, '', '', ['[', ']']);

        if (!StringUtils.isNullOrWhiteSpace(newSplitSeparator)) {
            try {
                this.artistSplitSeparators.push(newSplitSeparator.trim());
                this.settings.artistSplitSeparators = CollectionUtils.toString(this.artistSplitSeparators);
            } catch (e: unknown) {
                this.logger.error(
                    e,
                    `Could not add split separator "${newSplitSeparator}"`,
                    'BehaviorSettingsComponent',
                    'addSplitSeparatorAsync',
                );

                const errorText: string = await this.translatorService.getAsync('add-symbol-error');
                this.dialogService.showErrorDialog(errorText);
            }
        }
    }

    public async removeSplitSeparatorAsync(separator: string): Promise<void> {
        let dialogTitle: string = await this.translatorService.getAsync('remove-symbol');
        let dialogText: string = await this.translatorService.getAsync('confirm-remove-symbol', { symbol: separator });
        const userHasConfirmed: boolean = await this.dialogService.showConfirmationDialogAsync(dialogTitle, dialogText);

        if (userHasConfirmed) {
            try {
                const index = this.artistSplitSeparators.indexOf(separator);
                if (index !== -1) {
                    this.artistSplitSeparators.splice(index, 1);
                    this.settings.artistSplitSeparators = CollectionUtils.toString(this.artistSplitSeparators);
                }
            } catch (e: unknown) {
                this.logger.error(e, 'Could not remove split separator', 'BehaviorSettingsComponent', 'removeSplitSeparatorAsync');

                const errorText: string = await this.translatorService.getAsync('remove-symbol-error');
                this.dialogService.showErrorDialog(errorText);
            }
        }
    }

    public async addSplitExceptionAsync(): Promise<void> {
        const dialogTitle: string = await this.translatorService.getAsync('add-artist');
        const newSplitException: string = await this.dialogService.showInputDialogAsync(dialogTitle, '', '', []);

        if (!StringUtils.isNullOrWhiteSpace(newSplitException)) {
            try {
                this.artistSplitExceptions.push(newSplitException.trim());
                this.settings.artistSplitExceptions = CollectionUtils.toString(this.artistSplitExceptions);
            } catch (e: unknown) {
                this.logger.error(
                    e,
                    `Could not add split exception "${newSplitException}"`,
                    'BehaviorSettingsComponent',
                    'addSplitExceptionAsync',
                );

                const errorText: string = await this.translatorService.getAsync('add-artist-error');
                this.dialogService.showErrorDialog(errorText);
            }
        }
    }

    public async removeSplitExceptionAsync(exception: string): Promise<void> {
        let dialogTitle: string = await this.translatorService.getAsync('remove-artist');
        let dialogText: string = await this.translatorService.getAsync('confirm-remove-artist', { artist: exception });
        const userHasConfirmed: boolean = await this.dialogService.showConfirmationDialogAsync(dialogTitle, dialogText);

        if (userHasConfirmed) {
            try {
                const index = this.artistSplitExceptions.indexOf(exception);
                if (index !== -1) {
                    this.artistSplitExceptions.splice(index, 1);
                    this.settings.artistSplitExceptions = CollectionUtils.toString(this.artistSplitExceptions);
                }
            } catch (e: unknown) {
                this.logger.error(e, 'Could not remove split exception', 'BehaviorSettingsComponent', 'removeSplitExceptionAsync');

                const errorText: string = await this.translatorService.getAsync('remove-artist-error');
                this.dialogService.showErrorDialog(errorText);
            }
        }
    }

    public clampReplayGainPreAmp(): void {
        if (Number.isNaN(this.settings.replayGainPreAmp)) {
            this.settings.replayGainPreAmp = 0;
        }

        if (this.settings.replayGainPreAmp > 15) {
            this.settings.replayGainPreAmp = 15;
        }

        if (this.settings.replayGainPreAmp < -15) {
            this.settings.replayGainPreAmp = -15;
        }
    }

    public decreaseReplayGainPreAmp(): void {
        this.settings.replayGainPreAmp -= 0.5;
        this.clampReplayGainPreAmp();
    }

    public increaseReplayGainPreAmp(): void {
        this.settings.replayGainPreAmp += 0.5;
        this.clampReplayGainPreAmp();
    }
}
