import { Component, Inject, ViewEncapsulation } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { ReleaseMatch } from '../../../../services/track-identification/release-match';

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

    public getTrackPosition(release: ReleaseMatch): string {
        const track: string = release.trackCount > 0 ? `${release.trackNumber}/${release.trackCount}` : release.trackNumber.toString();

        return release.discNumber > 0 ? `${release.discNumber}-${track}` : track;
    }

    // E.g. "2013 · CD · Album + Compilation · GB · 5414939352451": what tells the editions of an album apart.
    public getReleaseDetails(release: ReleaseMatch): string {
        return [
            release.year > 0 ? release.year.toString() : '',
            release.releaseFormat,
            release.releaseTypes.join(' + '),
            release.releaseCountry,
            release.barcode,
        ]
            .filter((detail) => detail !== '')
            .join(' · ');
    }
}
