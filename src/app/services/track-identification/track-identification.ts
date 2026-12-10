import type { ITagPatch } from 'musicbrainz-api/tags';
import { IdentifiedRecording } from './identified-recording';
import { ReleaseMatch } from './release-match';

export class TrackIdentification {
    public constructor(
        public readonly recording: IdentifiedRecording,
        // Best first.
        public readonly releases: ReleaseMatch[],
        // The tags that every release matching the track's album agrees on: safe to fill in without asking.
        public readonly agreedRelease: ITagPatch,
    ) {}
}
