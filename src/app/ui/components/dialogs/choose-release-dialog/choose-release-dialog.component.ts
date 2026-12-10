import { Component, Inject, ViewEncapsulation } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { ReleaseMatch } from '../../../../services/track-identification/release-match';
import { TagPatchReader } from '../../../../services/track-identification/tag-patch-reader';

@Component({
    selector: 'app-choose-release-dialog',
    templateUrl: './choose-release-dialog.component.html',
    styleUrls: ['./choose-release-dialog.component.scss'],
    encapsulation: ViewEncapsulation.None,
    standalone: false,
})
export class ChooseReleaseDialogComponent {
    public selectedRelease: ReleaseMatch | undefined;

    public constructor(
        @Inject(MAT_DIALOG_DATA) public data: ReleaseMatch[],
        private dialogRef: MatDialogRef<ChooseReleaseDialogComponent, ReleaseMatch | undefined>,
    ) {
        this.selectedRelease = data[0];
    }

    public select(release: ReleaseMatch): void {
        this.selectedRelease = release;
    }

    public accept(release: ReleaseMatch | undefined): void {
        this.dialogRef.close(release);
    }

    // E.g. "{Awayland} - Villagers".
    public getTitle(release: ReleaseMatch): string {
        return [TagPatchReader.text(release.tags.album), TagPatchReader.text(release.tags.albumArtist)]
            .filter((text) => text !== '')
            .join(' - ');
    }

    // E.g. "1-9/11": empty when the track's position on the release is not known.
    public getTrackPosition(release: ReleaseMatch): string {
        const trackNumber: number = release.tags.track?.no ?? 0;
        const trackCount: number = release.tags.track?.of ?? 0;
        const discNumber: number = release.tags.disk?.no ?? 0;

        if (trackNumber <= 0) {
            return '';
        }

        const track: string = trackCount > 0 ? `${trackNumber}/${trackCount}` : trackNumber.toString();

        return discNumber > 0 ? `${discNumber}-${track}` : track;
    }

    // E.g. "2013 · CD · album + compilation · GB · 5414939352451": what tells the editions of an album apart.
    public getReleaseDetails(release: ReleaseMatch): string {
        const year: number = TagPatchReader.year(release.tags.date);

        return [
            year > 0 ? year.toString() : '',
            TagPatchReader.text(release.tags.media),
            TagPatchReader.list(release.tags.releaseType).join(' + '),
            TagPatchReader.text(release.tags.releaseCountry),
            TagPatchReader.text(release.tags.barcode),
        ]
            .filter((detail) => detail !== '')
            .join(' · ');
    }
}
