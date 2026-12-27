import { Component, OnDestroy, OnInit, ViewEncapsulation } from '@angular/core';
import { AppearanceServiceBase } from '../../../../services/appearance/appearance.service.base';
import { TranslatorServiceBase } from '../../../../services/translator/translator.service.base';
import { DesktopBase } from '../../../../common/io/desktop.base';
import { SettingsBase } from '../../../../common/settings/settings.base';
import { AudioVisualizerServiceBase } from '../../../../services/audio-visualizer/audio-visualizer.service.base';

import { IpcProxyBase } from '../../../../common/io/ipc-proxy.base';

@Component({
    selector: 'app-appearance-settings',
    host: { style: 'display: block; width: 100%;' },
    templateUrl: './appearance-settings.component.html',
    styleUrls: ['./appearance-settings.component.scss'],
    encapsulation: ViewEncapsulation.None,
    standalone: false
})
export class AppearanceSettingsComponent implements OnInit, OnDestroy {
    public constructor(
        public appearanceService: AppearanceServiceBase,
        public translatorService: TranslatorServiceBase,
        public audioVisualizerService: AudioVisualizerServiceBase,
        public settings: SettingsBase,
        private desktop: DesktopBase,
        private ipcProxy: IpcProxyBase,
    ) {}

    public zoomPercentages: number[] = [100, 125, 150, 175, 200];

    public get selectedZoomPercentage(): number {
        return this.settings.zoomPercentage;
    }

    public set selectedZoomPercentage(v: number) {
        this.settings.zoomPercentage = v;
        this.ipcProxy.sendToMainProcess('apply-zoom', undefined);
    }

    public ngOnDestroy(): void {
        this.appearanceService.stopWatchingThemesDirectory();
    }

    public ngOnInit(): void {
        this.appearanceService.startWatchingThemesDirectory();
    }

    public async openThemesDirectoryAsync(): Promise<void> {
        await this.desktop.openPathAsync(this.appearanceService.themesDirectoryPath);
    }

    public async openTranslationsDirectoryAsync(): Promise<void> {
        await this.desktop.openPathAsync(this.translatorService.translationsDirectoryPath);
    }

    public onUseThickSlidersChanged(useThickSliders: boolean): void {
        this.settings.useThickSliders = useThickSliders;

        if (useThickSliders) {
            this.settings.showWaveProgress = false;
        }
    }

    public onShowWaveProgressChanged(showWaveProgress: boolean): void {
        this.settings.showWaveProgress = showWaveProgress;

        if (showWaveProgress) {
            this.settings.useThickSliders = false;
        }
    }
}
