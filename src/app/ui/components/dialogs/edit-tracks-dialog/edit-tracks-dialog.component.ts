import { Component, Inject, OnInit, ViewEncapsulation } from '@angular/core';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { TrackModel } from '../../../../services/track/track-model';
import { IFileMetadata } from '../../../../common/metadata/i-file-metadata';
import { FileMetadataFactoryBase } from '../../../../common/metadata/file-metadata.factory.base';
import { CollectionUtils } from '../../../../common/utils/collections-utils';
import { Logger } from '../../../../common/logger';
import { DialogServiceBase } from '../../../../services/dialog/dialog.service.base';
import { TranslatorServiceBase } from '../../../../services/translator/translator.service.base';
import { MetadataService } from '../../../../services/metadata/metadata.service';
import { ImageComparisonStatus } from '../../../../services/metadata/image-comparison-status';
import { StringUtils } from '../../../../common/utils/string-utils';
import { DesktopBase } from '../../../../common/io/desktop.base';
import { ImageRenderData } from '../../../../services/metadata/image-render-data';
import { OnlineAlbumArtworkGetter } from '../../../../services/indexing/online-album-artwork-getter';
import { ImageProcessor } from '../../../../common/image-processor';
import { IndexingService } from '../../../../services/indexing/indexing.service';
import { MetadataPatcher } from '../../../../common/metadata/metadata-patcher';
import { TrackIdentifier } from '../../../../services/track-identification/track-identifier';
import { TrackIdentification } from '../../../../services/track-identification/track-identification';
import { IdentifiedRecording } from '../../../../services/track-identification/identified-recording';
import { ReleaseMatch } from '../../../../services/track-identification/release-match';
import { ExtendedTags, ExtendedTagsPatch } from '../../../../../../main/metadata/music-metadata-adapter';

@Component({
    selector: 'app-edit-tracks-dialog',
    templateUrl: './edit-tracks-dialog.component.html',
    styleUrls: ['./edit-tracks-dialog.component.scss'],
    encapsulation: ViewEncapsulation.None,
    standalone: false
})
export class EditTracksDialogComponent implements OnInit {
    private _tracks: TrackModel[];
    private _fileMetaDatas: IFileMetadata[] = [];
    private _multipleValuesText: string = '';
    private _shouldRemoveImages: boolean = false;
    private _newImageBuffer: Buffer | undefined;
    private _identification: TrackIdentification | undefined;
    // Tags the dialog does not show, changed by identifying: written on save, with the fields shown.
    private _extendedTagChanges: ExtendedTagsPatch = {};

    public constructor(
        private dialogService: DialogServiceBase,
        private translatorService: TranslatorServiceBase,
        private metadataService: MetadataService,
        private metadataPatcher: MetadataPatcher,
        private indexingService: IndexingService,
        private fileMetadataFactory: FileMetadataFactoryBase,
        private onlineAlbumArtworkGetter: OnlineAlbumArtworkGetter,
        private logger: Logger,
        private desktop: DesktopBase,
        private imageProcessor: ImageProcessor,
        private trackIdentifier: TrackIdentifier,
        @Inject(MAT_DIALOG_DATA) public data: TrackModel[],
    ) {}

    public imageComparisonStatus: ImageComparisonStatus = ImageComparisonStatus.None;
    public imageComparisonStatusEnum: typeof ImageComparisonStatus = ImageComparisonStatus;
    public canShowRemoveButton: boolean = false;
    public isIdentifying: boolean = false;

    public title: string = '';
    public artists: string = '';
    public albumTitle: string = '';
    public albumArtists: string = '';
    public year: string = '';
    public genres: string = '';
    public trackNumber: string = '';
    public trackCount: string = '';
    public discNumber: string = '';
    public discCount: string = '';
    public grouping: string = '';
    public comment: string = '';
    public imagePath: string = '';
    public composers: string = '';
    public conductor: string = '';
    public beatsPerMinute: string = '';

    public get canExportImage(): boolean {
        return (
            this.imageComparisonStatus === ImageComparisonStatus.Identical &&
            this.imagePath !== '' &&
            this._fileMetaDatas[0].picture !== undefined
        );
    }

    // A fingerprint identifies one recording, so this only makes sense for a single track.
    public get canIdentify(): boolean {
        return this._fileMetaDatas.length === 1 && this.data.length === 1;
    }

    public get canChooseRelease(): boolean {
        return (this._identification?.releases.length ?? 0) > 0;
    }

    public async ngOnInit(): Promise<void> {
        this._tracks = this.data;
        this._multipleValuesText = await this.translatorService.getAsync('multiple-values');
        await this.getFileMetaDatasAsync();
        this.setFields();
        await this.setImagePathAsync();
    }

    public async exportImageAsync(): Promise<void> {
        const selectedPath = await this.desktop.showSaveFileDialogAsync(
            this.translatorService.get('choose-image'),
            `${this.translatorService.get('image')}.png`,
        );

        if (!StringUtils.isNullOrWhiteSpace(selectedPath) && this.canExportImage) {
            await this.imageProcessor.convertImageBufferToFileAsync(this._fileMetaDatas[0].picture!, selectedPath);
        }
    }

    public async changeImageAsync(): Promise<void> {
        const selectedFile: string = await this.desktop.showSelectFileDialogAsync(this.translatorService.get('choose-image'));

        if (!StringUtils.isNullOrWhiteSpace(selectedFile)) {
            try {
                const renderData: ImageRenderData = await this.metadataService.getImageRenderDataAsync(selectedFile);
                this.setNewImageFromRenderData(renderData);
            } catch (e: unknown) {
                this.dialogService.showErrorDialog(await this.translatorService.getAsync('change-image-error'));
            }
        }
    }

    public async downloadImageAsync(): Promise<void> {
        try {
            const onlineAlbumArtwork: Buffer | undefined = await this.onlineAlbumArtworkGetter.getOnlineArtworkAsync(
                this._fileMetaDatas[0],
            );

            if (onlineAlbumArtwork) {
                const renderData: ImageRenderData = await this.metadataService.getImageRenderDataAsync(onlineAlbumArtwork);
                this.setNewImageFromRenderData(renderData);
            } else {
                this.dialogService.showInfoDialog(await this.translatorService.getAsync('no-image-found-online'));
            }
        } catch (e: unknown) {
            if (e instanceof Error) {
                this.logger.error(e, 'Failed to download image', 'EditTracksDialogComponent', 'downloadImageAsync');
            }
            this.dialogService.showErrorDialog(await this.translatorService.getAsync('download-image-error'));
        }
    }

    /**
     * Fills in what the track's sound tells, without asking: the recording's metadata, and the album fields that all of its
     * releases matching the album agree on. The user reviews them, and OK saves them.
     */
    public async identifyAsync(): Promise<void> {
        if (!this.canIdentify || this.isIdentifying) {
            return;
        }

        this.isIdentifying = true;

        try {
            let identification: TrackIdentification | undefined;

            try {
                identification = await this.trackIdentifier.identifyAsync(this._fileMetaDatas[0].path, this.albumTitle);
            } catch (e: unknown) {
                this.logger.error(e, 'Failed to identify track', 'EditTracksDialogComponent', 'identifyAsync');
                this.dialogService.showErrorDialog(await this.translatorService.getAsync('identify-track-error'));
                return;
            }

            if (identification === undefined) {
                this.dialogService.showInfoDialog(await this.translatorService.getAsync('no-track-matches-found'));
                return;
            }

            const isOtherRecording: boolean = this.getExtendedTag('mbRecordingId') !== identification.recording.recordingId;

            this._identification = identification;
            this.applyRecording(identification.recording, isOtherRecording);
            // Release identifiers of another recording would be wrong for this one: clear those the releases do not agree on.
            this.applyRelease(identification.agreedRelease, isOtherRecording);
            // Without asking, a cover is only added, never replaced.
            await this.showReleaseGroupCoverAsync(identification.agreedRelease.releaseGroupId, false);
        } finally {
            this.isIdentifying = false;
        }
    }

    public async chooseReleaseAsync(): Promise<void> {
        if (!this.canChooseRelease || this.isIdentifying) {
            return;
        }

        const release: ReleaseMatch | undefined = await this.dialogService.showChooseReleaseDialogAsync(this._identification!.releases);

        if (release === undefined) {
            return;
        }

        this.applyRelease(release, true);
        this.isIdentifying = true;

        try {
            await this.showReleaseGroupCoverAsync(release.releaseGroupId, true);
        } finally {
            this.isIdentifying = false;
        }
    }

    // Shows the release group's cover as the new image, saved on OK. Failing to get it is no reason to bother the user.
    private async showReleaseGroupCoverAsync(releaseGroupId: string | undefined, replaceImage: boolean): Promise<void> {
        if (releaseGroupId === undefined || releaseGroupId === '' || (!replaceImage && this.hasImage)) {
            return;
        }

        try {
            const cover: Buffer | undefined = await this.trackIdentifier.getReleaseGroupCoverAsync(releaseGroupId);

            if (cover === undefined) {
                this.logger.info(`Release group ${releaseGroupId} has no cover`, 'EditTracksDialogComponent', 'showReleaseGroupCoverAsync');
                return;
            }

            this._shouldRemoveImages = false;
            this.setNewImageFromRenderData(await this.metadataService.getImageRenderDataAsync(cover));
        } catch (e: unknown) {
            this.logger.error(
                e,
                `Failed to get the cover of release group ${releaseGroupId}`,
                'EditTracksDialogComponent',
                'showReleaseGroupCoverAsync',
            );
        }
    }

    private get hasImage(): boolean {
        return this._newImageBuffer !== undefined || (!this._shouldRemoveImages && this._fileMetaDatas[0]?.picture !== undefined);
    }

    private applyRecording(recording: IdentifiedRecording, clearUnknown: boolean): void {
        this.title = recording.title;
        this.artists = CollectionUtils.toSemicolonSeparatedString(recording.artists);

        if (recording.genres.length > 0) {
            this.genres = CollectionUtils.toSemicolonSeparatedString(recording.genres);
        }

        if (recording.credits.composers.length > 0) {
            this.composers = CollectionUtils.toSemicolonSeparatedString(recording.credits.composers);
        }

        if (recording.credits.conductors.length > 0) {
            this.conductor = recording.credits.conductors.join('; ');
        }

        // Identifiers belong to the recording: those of another recording are cleared.
        this.setExtendedTag('mbRecordingId', recording.recordingId, true);
        this.setExtendedTag('acoustId', recording.acoustId, true);
        this.setExtendedTag('mbArtistId', recording.artistIds, clearUnknown);
        this.setExtendedTag('isrcs', recording.isrcs, clearUnknown);
        this.setExtendedTag('mbWorkId', recording.workId, clearUnknown);

        // Credits MusicBrainz lacks may still be right: they are kept.
        this.setExtendedTag('lyricists', recording.credits.lyricists, false);
        this.setExtendedTag('writers', recording.credits.writers, false);
        this.setExtendedTag('arrangers', recording.credits.arrangers, false);
        this.setExtendedTag('producers', recording.credits.producers, false);
        this.setExtendedTag('engineers', recording.credits.engineers, false);
        this.setExtendedTag('mixers', recording.credits.mixers, false);
        this.setExtendedTag('remixers', recording.credits.remixers, false);
    }

    // Fills in what the release knows. With clearUnknown, clears the release tags it does not know, as they describe
    // another release; the fields shown are kept.
    private applyRelease(release: Partial<ReleaseMatch>, clearUnknown: boolean): void {
        if (release.album !== undefined && release.album !== '') {
            this.albumTitle = release.album;
        }

        if (release.albumArtists !== undefined && release.albumArtists.length > 0) {
            this.albumArtists = CollectionUtils.toSemicolonSeparatedString(release.albumArtists);
        }

        if (release.year !== undefined && release.year > 0) {
            this.year = release.year.toString();
        }

        if (release.trackNumber !== undefined && release.trackNumber > 0) {
            this.trackNumber = release.trackNumber.toString();
        }

        if (release.trackCount !== undefined && release.trackCount > 0) {
            this.trackCount = release.trackCount.toString();
        }

        if (release.discNumber !== undefined && release.discNumber > 0) {
            this.discNumber = release.discNumber.toString();
        }

        this.setExtendedTag('mbReleaseId', release.releaseId, clearUnknown);
        this.setExtendedTag('mbReleaseGroupId', release.releaseGroupId, clearUnknown);
        this.setExtendedTag('mbReleaseTrackId', release.releaseTrackId, clearUnknown);
        this.setExtendedTag('mbAlbumArtistId', release.albumArtistIds, clearUnknown);
        this.setExtendedTag('releaseCountry', release.releaseCountry, clearUnknown);
        this.setExtendedTag('media', release.releaseFormat, clearUnknown);
        this.setExtendedTag('barcode', release.barcode, clearUnknown);
        // Lowercase, as MusicBrainz Picard writes them.
        this.setExtendedTag('releaseStatus', release.releaseStatus?.toLowerCase(), clearUnknown);
        this.setExtendedTag(
            'releaseType',
            release.releaseTypes?.map((type) => type.toLowerCase()),
            clearUnknown,
        );
    }

    // Sets a known value; an unknown one (undefined or empty) clears the tag, or keeps it.
    private setExtendedTag<K extends keyof ExtendedTags>(key: K, value: ExtendedTags[K] | undefined, clearUnknown: boolean): void {
        if (value !== undefined && value.length > 0) {
            this._extendedTagChanges[key] = value;
        } else if (clearUnknown) {
            this._extendedTagChanges[key] = null;
        }
    }

    private getExtendedTag<K extends keyof ExtendedTags>(key: K): ExtendedTags[K] | undefined {
        const changed = this._extendedTagChanges[key];

        return (changed !== undefined ? changed : this._fileMetaDatas[0]?.extendedTags[key]) ?? undefined;
    }

    private setNewImageFromRenderData(renderData: ImageRenderData): void {
        this.imagePath = renderData.imageUrl;
        this._newImageBuffer = renderData.imageBuffer;
        this.canShowRemoveButton = true;
        this.imageComparisonStatus = ImageComparisonStatus.Identical;
    }

    public removeImage(): void {
        this.canShowRemoveButton = false;
        this._shouldRemoveImages = true;
        this.imagePath = '';
    }

    private async getFileMetaDatasAsync(): Promise<void> {
        let numberOfErrors: number = 0;
        for (const track of this._tracks) {
            try {
                this._fileMetaDatas.push(await this.fileMetadataFactory.createAsync(track.path));
            } catch (e: unknown) {
                numberOfErrors++;
                if (e instanceof Error) {
                    this.logger.error(
                        e,
                        `Failed to get metadata for track: ${track.path}`,
                        'EditTracksDialogComponent',
                        'getFileMetaDatasAsync',
                    );
                }
            }
        }

        let errorText = await this.translatorService.getAsync('read-tags-error-single-file');

        if (numberOfErrors > 0) {
            if (numberOfErrors > 1) {
                errorText = await this.translatorService.getAsync('read-tags-error-multiple-files', { numberOfFiles: numberOfErrors });
            }
            this.dialogService.showErrorDialog(errorText);
        }
    }

    private setFields(): void {
        this.imageComparisonStatus = this.metadataService.compareImages(this._fileMetaDatas);

        if (this.imageComparisonStatus !== ImageComparisonStatus.None) {
            this.canShowRemoveButton = true;
        }

        if (this._fileMetaDatas.length === 1) {
            this.title = this._fileMetaDatas[0].title;
            this.artists = CollectionUtils.toSemicolonSeparatedString(
                this.metadataPatcher.joinUnsplittableMetadata(this._fileMetaDatas[0].artists),
            );
            this.albumTitle = this._fileMetaDatas[0].album;
            this.albumArtists = CollectionUtils.toSemicolonSeparatedString(
                this.metadataPatcher.joinUnsplittableMetadata(this._fileMetaDatas[0].albumArtists),
            );
            this.year = this.saveGetNumberAsString(this._fileMetaDatas[0].year);
            this.genres = CollectionUtils.toSemicolonSeparatedString(
                this.metadataPatcher.joinUnsplittableMetadata(this._fileMetaDatas[0].genres),
            );
            this.trackNumber = this.saveGetNumberAsString(this._fileMetaDatas[0].trackNumber);
            this.trackCount = this.saveGetNumberAsString(this._fileMetaDatas[0].trackCount);
            this.discNumber = this.saveGetNumberAsString(this._fileMetaDatas[0].discNumber);
            this.discCount = this.saveGetNumberAsString(this._fileMetaDatas[0].discCount);
            this.grouping = this._fileMetaDatas[0].grouping;
            this.comment = this._fileMetaDatas[0].comment;
            this.composers = CollectionUtils.toSemicolonSeparatedString(
                this.metadataPatcher.joinUnsplittableMetadata(this._fileMetaDatas[0].composers),
            );
            this.conductor = this._fileMetaDatas[0].conductor;
            this.beatsPerMinute = this.saveGetNumberAsString(this._fileMetaDatas[0].beatsPerMinute);
        } else if (this._fileMetaDatas.length > 1) {
            const allTitlesSame = this._fileMetaDatas.every((track) => track.title === this._fileMetaDatas[0].title);
            this.title = allTitlesSame ? this._fileMetaDatas[0].title : this._multipleValuesText;

            this.artists = this.getSharedArrayField((track) => track.artists);

            const allAlbumTitlesSame = this._fileMetaDatas.every((track) => track.album === this._fileMetaDatas[0].album);
            this.albumTitle = allAlbumTitlesSame ? this._fileMetaDatas[0].album : this._multipleValuesText;

            this.albumArtists = this.getSharedArrayField((track) => track.albumArtists);

            const allYearsSame = this._fileMetaDatas.every((track) => track.year === this._fileMetaDatas[0].year);
            this.year = allYearsSame ? this.saveGetNumberAsString(this._fileMetaDatas[0].year) : this._multipleValuesText;

            this.genres = this.getSharedArrayField((track) => track.genres);

            const allTrackNumbersSame = this._fileMetaDatas.every((track) => track.trackNumber === this._fileMetaDatas[0].trackNumber);
            this.trackNumber = allTrackNumbersSame
                ? this.saveGetNumberAsString(this._fileMetaDatas[0].trackNumber)
                : this._multipleValuesText;

            const allTrackCountsSame = this._fileMetaDatas.every((track) => track.trackCount === this._fileMetaDatas[0].trackCount);
            this.trackCount = allTrackCountsSame ? this.saveGetNumberAsString(this._fileMetaDatas[0].trackCount) : this._multipleValuesText;

            const allDiscNumbersSame = this._fileMetaDatas.every((track) => track.discNumber === this._fileMetaDatas[0].discNumber);
            this.discNumber = allDiscNumbersSame ? this.saveGetNumberAsString(this._fileMetaDatas[0].discNumber) : this._multipleValuesText;

            const allDiscCountsSame = this._fileMetaDatas.every((track) => track.discCount === this._fileMetaDatas[0].discCount);
            this.discCount = allDiscCountsSame ? this.saveGetNumberAsString(this._fileMetaDatas[0].discCount) : this._multipleValuesText;

            const allGroupingsSame = this._fileMetaDatas.every((track) => track.grouping === this._fileMetaDatas[0].grouping);
            this.grouping = allGroupingsSame ? this._fileMetaDatas[0].grouping : this._multipleValuesText;

            const allCommentsSame = this._fileMetaDatas.every((track) => track.comment === this._fileMetaDatas[0].comment);
            this.comment = allCommentsSame ? this._fileMetaDatas[0].comment : this._multipleValuesText;

            this.composers = this.getSharedArrayField((track) => track.composers);

            const allConductorsSame = this._fileMetaDatas.every((track) => track.conductor === this._fileMetaDatas[0].conductor);
            this.conductor = allConductorsSame ? this._fileMetaDatas[0].conductor : this._multipleValuesText;

            const allBpmSame = this._fileMetaDatas.every((track) => track.beatsPerMinute === this._fileMetaDatas[0].beatsPerMinute);
            this.beatsPerMinute = allBpmSame ? this.saveGetNumberAsString(this._fileMetaDatas[0].beatsPerMinute) : this._multipleValuesText;
        }
    }

    private getSharedArrayField(selector: (metadata: IFileMetadata) => string[]): string {
        const first = selector(this._fileMetaDatas[0]);
        const allSame = this._fileMetaDatas.every((metadata) => {
            const values = selector(metadata);
            return values.length === first.length && values.every((value, index) => value === first[index]);
        });

        return allSame
            ? CollectionUtils.toSemicolonSeparatedString(this.metadataPatcher.joinUnsplittableMetadata(first))
            : this._multipleValuesText;
    }

    private async setImagePathAsync(): Promise<void> {
        this.imagePath = await this.metadataService.createTrackImageUrlAsync(this._tracks[0]);
    }

    public async saveMetadataAsync(): Promise<void> {
        let numberOfErrors: number = 0;

        for (const fileMetaData of this._fileMetaDatas) {
            try {
                if (this.title !== this._multipleValuesText) {
                    fileMetaData.title = this.title;
                }
                if (this.artists !== this._multipleValuesText) {
                    fileMetaData.artists = CollectionUtils.fromSemicolonSeparatedString(this.artists);
                }
                if (this.albumTitle !== this._multipleValuesText) {
                    fileMetaData.album = this.albumTitle;
                }
                if (this.albumArtists !== this._multipleValuesText) {
                    fileMetaData.albumArtists = CollectionUtils.fromSemicolonSeparatedString(this.albumArtists);
                }
                if (this.year !== this._multipleValuesText) {
                    fileMetaData.year = this.saveSetNumberFromString(this.year);
                }
                if (this.genres !== this._multipleValuesText) {
                    fileMetaData.genres = CollectionUtils.fromSemicolonSeparatedString(this.genres);
                }
                if (this.trackNumber !== this._multipleValuesText) {
                    fileMetaData.trackNumber = this.saveSetNumberFromString(this.trackNumber);
                }
                if (this.trackCount !== this._multipleValuesText) {
                    fileMetaData.trackCount = this.saveSetNumberFromString(this.trackCount);
                }
                if (this.discNumber !== this._multipleValuesText) {
                    fileMetaData.discNumber = this.saveSetNumberFromString(this.discNumber);
                }
                if (this.discCount !== this._multipleValuesText) {
                    fileMetaData.discCount = this.saveSetNumberFromString(this.discCount);
                }
                if (this.grouping !== this._multipleValuesText) {
                    fileMetaData.grouping = this.grouping;
                }
                if (this.comment !== this._multipleValuesText) {
                    fileMetaData.comment = this.comment;
                }
                if (this.composers !== this._multipleValuesText) {
                    fileMetaData.composers = CollectionUtils.fromSemicolonSeparatedString(this.composers);
                }
                if (this.conductor !== this._multipleValuesText) {
                    fileMetaData.conductor = this.conductor;
                }
                if (this.beatsPerMinute !== this._multipleValuesText) {
                    fileMetaData.beatsPerMinute = this.saveSetNumberFromString(this.beatsPerMinute);
                }

                if (this._shouldRemoveImages) {
                    fileMetaData.picture = undefined;
                } else if (this._newImageBuffer != undefined) {
                    fileMetaData.picture = this._newImageBuffer;
                }

                fileMetaData.extendedTags = { ...fileMetaData.extendedTags, ...this._extendedTagChanges };

                await fileMetaData.save();
            } catch (e: unknown) {
                numberOfErrors++;
                this.logger.error(
                    e,
                    `Failed to save metadata for file "${fileMetaData.path}"`,
                    'EditTracksDialogComponent',
                    'saveMetadata',
                );
            }
        }

        if (numberOfErrors > 0) {
            const message =
                numberOfErrors === 1
                    ? await this.translatorService.getAsync('save-tags-error-single-file')
                    : await this.translatorService.getAsync('save-tags-error-multiple-files', { numberOfFiles: numberOfErrors });
            this.dialogService.showErrorDialog(message);
        }

        try {
            await this.indexingService.indexAfterTagChangeAsync(this._fileMetaDatas);
        } catch (e: unknown) {
            if (e instanceof Error) {
                this.logger.error(e, 'Failed to index', 'EditTracksDialogComponent', 'saveMetadata');
            }
        }
    }

    private saveGetNumberAsString(number: number): string {
        if (number === 0) {
            return '';
        }

        return number.toString();
    }

    private saveSetNumberFromString(value: string): number {
        if (value === '') {
            return 0;
        }

        const number = parseInt(value);

        if (isNaN(number)) {
            return 0;
        }

        return number;
    }
}
