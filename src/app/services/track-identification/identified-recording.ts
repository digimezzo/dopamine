/**
 * What MusicBrainz knows about a recording, whatever release it is on: the metadata Identify can fill in without asking.
 */
export class IdentifiedRecording {
    public constructor(
        public readonly recordingId: string,
        public readonly acoustId: string,
        public readonly score: number,
        public readonly title: string,
        public readonly artists: string[],
        public readonly artistIds: string[],
        public readonly genres: string[],
        public readonly isrcs: string[],
        public readonly workId: string,
        public readonly credits: RecordingCredits,
    ) {}
}

/** People credited on the recording or, for composers, lyricists and writers, on the work it performs. */
export interface RecordingCredits {
    composers: string[];
    lyricists: string[];
    writers: string[];
    conductors: string[];
    arrangers: string[];
    producers: string[];
    engineers: string[];
    mixers: string[];
    remixers: string[];
}
