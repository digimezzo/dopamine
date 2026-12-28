import { Component, Inject, OnInit, ViewEncapsulation } from '@angular/core';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { AudioProperties } from '../../../../../../main/metadata/music-metadata-adapter';
import { FileAccessBase } from '../../../../common/io/file-access.base';
import { Logger } from '../../../../common/logger';
import { AudioPropertiesReader } from '../../../../common/metadata/audio-properties-reader';
import { TrackModel } from '../../../../services/track/track-model';
import { TranslatorServiceBase } from '../../../../services/translator/translator.service.base';
import { FormatTrackDurationPipe } from '../../../pipes/format-track-duration.pipe';

export interface TrackInformationRow {
    label: string;
    value: string;
}

@Component({
    selector: 'app-track-information-dialog',
    templateUrl: './track-information-dialog.component.html',
    styleUrls: ['./track-information-dialog.component.scss'],
    encapsulation: ViewEncapsulation.None,
    standalone: false,
})
export class TrackInformationDialogComponent implements OnInit {
    public constructor(
        @Inject(MAT_DIALOG_DATA) public track: TrackModel,
        private audioPropertiesReader: AudioPropertiesReader,
        private fileAccess: FileAccessBase,
        private translatorService: TranslatorServiceBase,
        private logger: Logger,
    ) {}

    public rows: TrackInformationRow[] = [];

    public async ngOnInit(): Promise<void> {
        let properties: AudioProperties | undefined;

        try {
            properties = await this.audioPropertiesReader.readAsync(this.track.path);
        } catch (e: unknown) {
            this.logger.error(e, `Could not read audio properties of '${this.track.path}'`, 'TrackInformationDialogComponent', 'ngOnInit');
        }

        this.rows = this.createRows(properties);
    }

    private createRows(properties: AudioProperties | undefined): TrackInformationRow[] {
        const rows: TrackInformationRow[] = [];
        const add = (key: string, value: string): void => {
            if (value !== '') {
                rows.push({ label: key, value: value });
            }
        };

        add('file-name', this.fileAccess.getFileName(this.track.path));
        add('location', this.fileAccess.getDirectoryPath(this.track.path));
        add('file-type', this.fileAccess.getFileExtension(this.track.path).replace('.', '').toUpperCase());
        add('file-size', this.getFileSize());

        if (properties == undefined) {
            return rows;
        }

        add('codec', properties.codec);

        if (properties.lossless != undefined) {
            add('audio-quality', this.translatorService.get(properties.lossless ? 'lossless' : 'lossy'));
        }

        if (properties.durationInMilliseconds > 0) {
            add('duration', new FormatTrackDurationPipe().transform(properties.durationInMilliseconds));
        }

        if (properties.bitRate > 0) {
            add('bitrate', `${properties.bitRate} kbps`);
        }

        if (properties.sampleRate > 0) {
            add('sample-rate', `${properties.sampleRate / 1000} kHz`);
        }

        if (properties.bitsPerSample > 0) {
            add('bit-depth', `${properties.bitsPerSample} bit`);
        }

        if (properties.numberOfChannels > 0) {
            add('channels', this.getChannels(properties.numberOfChannels));
        }

        return rows;
    }

    private getChannels(numberOfChannels: number): string {
        if (numberOfChannels === 1) {
            return this.translatorService.get('mono');
        }

        if (numberOfChannels === 2) {
            return this.translatorService.get('stereo');
        }

        return numberOfChannels.toString();
    }

    private getFileSize(): string {
        try {
            const bytes: number = this.fileAccess.getFileSizeInBytes(this.track.path);

            if (bytes >= 1024 * 1024) {
                return `${(bytes / (1024 * 1024)).toFixed(1)} ${this.translatorService.get('mega-bytes')}`;
            }

            return `${Math.round(bytes / 1024)} ${this.translatorService.get('kilo-bytes')}`;
        } catch (e: unknown) {
            this.logger.error(e, `Could not get size of '${this.track.path}'`, 'TrackInformationDialogComponent', 'getFileSize');
            return '';
        }
    }
}
