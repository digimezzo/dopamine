import type { ITagPatch } from 'musicbrainz-api/tags';

/**
 * The identified recording as it appears on one release.
 */
export interface ReleaseMatch {
    releaseId: string;
    // Under music-metadata's common names, as musicbrainz-api maps the recording on this release.
    tags: ITagPatch;
}
