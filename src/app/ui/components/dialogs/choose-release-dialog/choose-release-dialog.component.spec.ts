import { MatDialogRef } from '@angular/material/dialog';
import { IMock, Mock, Times } from 'typemoq';
import { ChooseReleaseDialogComponent } from './choose-release-dialog.component';
import { ReleaseMatch } from '../../../../services/track-identification/release-match';

function createRelease(overrides: Partial<ReleaseMatch> = {}): ReleaseMatch {
    return {
        releaseId: 'release-cd-gb',
        releaseGroupId: 'release-group-1',
        releaseTrackId: 'release-track-1',
        trackTitle: 'Grateful Song',
        album: '{Awayland}',
        albumArtists: ['Villagers'],
        albumArtistIds: ['villagers-id'],
        year: 2013,
        trackNumber: 9,
        trackCount: 11,
        discNumber: 1,
        releaseTypes: ['Album'],
        releaseStatus: 'Official',
        releaseCountry: 'GB',
        releaseFormat: 'CD',
        barcode: '5414939352451',
        ...overrides,
    };
}

describe('ChooseReleaseDialogComponent', () => {
    let dialogRefMock: IMock<MatDialogRef<ChooseReleaseDialogComponent, ReleaseMatch | undefined>>;
    const cd = createRelease();
    const digital = createRelease({
        releaseId: 'release-digital',
        year: 0,
        trackCount: 0,
        discNumber: 0,
        releaseTypes: ['Album', 'Compilation'],
        releaseCountry: '',
        releaseFormat: 'Digital Media',
        barcode: '',
    });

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
    });

    it('should show what tells the releases apart, leaving out what is unknown', () => {
        const component = createComponent([cd, digital]);

        expect(component.getReleaseDetails(cd)).toBe('2013 · CD · Album · GB · 5414939352451');
        expect(component.getReleaseDetails(digital)).toBe('Digital Media · Album + Compilation');
    });
});
