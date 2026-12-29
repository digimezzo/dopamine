import { Component, Inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { RadioStationData } from '../../../../services/dialog/radio-station-data';

@Component({
    selector: 'app-radio-station-dialog',
    templateUrl: './radio-station-dialog.component.html',
    standalone: false,
})
export class RadioStationDialogComponent {
    public name: string;
    public url: string;

    public constructor(
        @Inject(MAT_DIALOG_DATA) public data: RadioStationData,
        private dialogRef: MatDialogRef<RadioStationDialogComponent, RadioStationData>,
    ) {
        this.name = data.name;
        this.url = data.url;
    }

    public get isValid(): boolean {
        return /^https?:\/\/[^\s/]+\S*$/i.test(this.url.trim());
    }

    // Closing in any other way returns no result, so cancel never saves anything
    public confirm(): void {
        if (!this.isValid) {
            return;
        }

        const url: string = this.url.trim();
        const name: string = this.name.trim();

        this.dialogRef.close(new RadioStationData(this.data.dialogTitle, name !== '' ? name : url, url));
    }
}
