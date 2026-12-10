export class AcoustIdRecording {
    public constructor(
        public readonly recordingId: string,
        // How many fingerprint submissions link this recording: the tie-breaker between recordings sharing a fingerprint.
        public readonly sources: number,
    ) {}
}

export class AcoustIdResult {
    public constructor(
        public readonly acoustId: string,
        public readonly score: number,
        public readonly recordings: AcoustIdRecording[],
    ) {}
}
