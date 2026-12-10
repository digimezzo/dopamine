import { MatDialogRef } from '@angular/material/dialog';
import { IMock, Mock, Times } from 'typemoq';
import { ChooseReleaseDialogComponent } from './choose-release-dialog.component';
import type { ITagPatch } from 'musicbrainz-api/tags';
import { ReleaseMatch } from '../../../../services/track-identification/release-match';

function createRelease(releaseId: string, tags: ITagPatch): ReleaseMatch {
    return { releaseId: releaseId, tags: tags };
}

describe('ChooseReleaseDialogComponent', () => {
    let dialogRefMock: IMock<MatDialogRef<ChooseReleaseDialogComponent, ReleaseMatch | undefined>>;
    // As musicbrainz-api's toTagPatch() gives them.
    const cd = createRelease('release-cd-gb', {
        album: '{Awayland}',
        albumArtist: 'Villagers',
        date: '2013-01-14',
        track: { no: 9, of: 11 },
        disk: { no: 1 },
        releaseType: ['album'],
        releaseCountry: 'GB',
        media: 'CD',
        barcode: '5414939352451',
    });
    const digital = createRelease('release-digital', {
        album: '{Awayland}',
        albumArtist: 'Villagers',
        date: null,
        track: { no: 9, of: null },
        releaseType: ['album', 'compilation'],
        releaseCountry: null,
        media: 'Digital Media',
        barcode: null,
    });
    const unknownPosition = createRelease('release-unknown', { album: '{Awayland}' });

    function createComponent(releases: ReleaseMatch[]): ChooseReleaseDialogComponent {
        return new ChooseReleaseDialogComponent(releases, dialogRefMock.object);
    }

    beforeEach(() => {
        dialogRefMock = Mock.ofType<MatDialogRef<ChooseReleaseDialogComponent, ReleaseMatch | undefined>>();
    });

    it('should preselect the best release', () => {
        expect(createComponent([cd, digital]).selectedRelease).toBe(cd);
    });

    it('should select a release', () => {
        const component = createComponent([cd, digital]);

        component.select(digital);

        expect(component.selectedRelease).toBe(digital);
    });

    it('should close with the accepted release, or with nothing on cancel', () => {
        const component = createComponent([cd, digital]);

        component.accept(digital);
        component.accept(undefined);

        dialogRefMock.verify((x) => x.close(digital), Times.once());
        dialogRefMock.verify((x) => x.close(undefined), Times.once());
    });

    it('should show the track position with the disc and track count when known', () => {
        const component = createComponent([cd, digital]);

        expect(component.getTrackPosition(cd)).toBe('1-9/11');
        expect(component.getTrackPosition(digital)).toBe('9');
        expect(component.getTrackPosition(unknownPosition)).toBe('');
    });

    it('should show what tells the releases apart, leaving out what is unknown', () => {
        const component = createComponent([cd, digital]);

        expect(component.getReleaseDetails(cd)).toBe('2013 · CD · album · GB · 5414939352451');
        expect(component.getReleaseDetails(digital)).toBe('Digital Media · album + compilation');
    });

    it('should show the album and its artist as credited', () => {
        const component = createComponent([cd, unknownPosition]);

        expect(component.getTitle(cd)).toBe('{Awayland} - Villagers');
        expect(component.getTitle(unknownPosition)).toBe('{Awayland}');
    });
});
