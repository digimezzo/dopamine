import type { ITagPatch } from 'musicbrainz-api/tags';

/**
 * What MusicBrainz knows about a recording, whatever release it is on: the metadata Identify can fill in without asking.
 */
export class IdentifiedRecording {
    public constructor(
        public readonly recordingId: string,
        public readonly acoustId: string,
        public readonly score: number,
        // Under music-metadata's common names, as musicbrainz-api maps the recording without a release.
        public readonly tags: ITagPatch,
    ) {}
}
