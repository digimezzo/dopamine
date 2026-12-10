import { Injectable } from '@angular/core';
import type { IRecording } from 'musicbrainz-api';
import type { ITagNumberPair, ITagPatch, ITagPatchOptions } from 'musicbrainz-api/tags';
import { AcoustIdApi } from '../../common/api/acoustid/acoustid.api';
import { AcoustIdResult } from '../../common/api/acoustid/acoustid-result';
import { MusicBrainzApi } from '../../common/api/musicbrainz/musicbrainz.api';
import { AudioFingerprint } from '../../common/audio/audio-fingerprint';
import { AudioFingerprinter } from '../../common/audio/audio-fingerprinter';
import { Logger } from '../../common/logger';
import { ImageProcessor } from '../../common/image-processor';
import { IdentifiedRecording } from './identified-recording';
import { ReleaseMatch } from './release-match';
import { TrackIdentification } from './track-identification';
import { TagPatchReader } from './tag-patch-reader';

type TagMapping = typeof import('musicbrainz-api/tags');

interface RecordingCandidate {
    recordingId: string;
    acoustId: string;
    score: number;
    sources: number;
}

/**
 * Identifies a track by its sound: its AcoustID fingerprint gives the MusicBrainz recording, and that recording's releases.
 * musicbrainz-api maps them to tags, under music-metadata's common names, as Picard tags files.
 */
@Injectable()
export class TrackIdentifier {
    // AcoustID scores below this are rarely the same recording.
    public static readonly minimumScore: number = 0.5;
    // MusicBrainz allows one request per second: when the best recording is on no release matching the track's album,
    // look at no more than this many recordings for one that is.
    public static readonly maximumNumberOfRecordings: number = 3;
    private static readonly maximumNumberOfGenres: number = 3;

    public constructor(
        private audioFingerprinter: AudioFingerprinter,
        private acoustIdApi: AcoustIdApi,
        private musicBrainzApi: MusicBrainzApi,
        private imageProcessor: ImageProcessor,
        private logger: Logger,
    ) {}

    /**
     * Downloads the release group's front cover from the Cover Art Archive.
     * @returns undefined when it has none.
     */
    public async getReleaseGroupCoverAsync(releaseGroupId: string): Promise<Buffer | undefined> {
        const coverUrl: string | undefined = await this.musicBrainzApi.getReleaseGroupFrontCoverUrlAsync(releaseGroupId);

        return coverUrl === undefined ? undefined : this.imageProcessor.convertOnlineImageToBufferAsync(coverUrl);
    }

    /**
     * @param album The track's current album, to prefer the recording, and the releases, it is on.
     * @returns undefined when AcoustID knows no recording for this sound.
     */
    public async identifyAsync(audioFilePath: string, album: string): Promise<TrackIdentification | undefined> {
        const audioFingerprint: AudioFingerprint = await this.audioFingerprinter.calculateFingerprintAsync(audioFilePath);
        const acoustIdResults: AcoustIdResult[] = await this.acoustIdApi.lookupAsync(
            audioFingerprint.fingerprint,
            audioFingerprint.durationInSeconds,
        );

        const candidates: RecordingCandidate[] = this.getRecordingCandidates(acoustIdResults);

        if (candidates.length === 0) {
            return undefined;
        }

        let identified: { candidate: RecordingCandidate; recording: IRecording } | undefined;
        let lastError: unknown;

        for (const candidate of candidates.slice(0, TrackIdentifier.maximumNumberOfRecordings)) {
            let recording: IRecording;

            try {
                recording = await this.musicBrainzApi.getRecordingAsync(candidate.recordingId);
            } catch (e: unknown) {
                lastError = e;
                this.logger.error(e, `Could not get MusicBrainz recording ${candidate.recordingId}`, 'TrackIdentifier', 'identifyAsync');
                continue;
            }

            identified ??= { candidate: candidate, recording: recording };

            if (this.isNullOrEmpty(album) || (recording.releases ?? []).some((release) => this.isOnAlbum(release.title, album))) {
                identified = { candidate: candidate, recording: recording };
                break;
            }
        }

        if (identified === undefined) {
            throw lastError;
        }

        const tagMapping: TagMapping = await this.musicBrainzApi.getTagMappingAsync();
        const { candidate, recording } = identified;
        const options: ITagPatchOptions = { acoustId: candidate.acoustId, maxGenres: TrackIdentifier.maximumNumberOfGenres };
        const releases: ReleaseMatch[] = tagMapping.sortReleases(recording.releases ?? []).map((release) => ({
            releaseId: release.id,
            tags: tagMapping.toTagPatch(recording, { ...options, release: release.id }),
        }));

        return new TrackIdentification(
            new IdentifiedRecording(recording.id, candidate.acoustId, candidate.score, tagMapping.toTagPatch(recording, options)),
            releases,
            this.getAgreedRelease(releases, album),
        );
    }

    // Best first: by AcoustID score, then, as Picard does, by how many submissions link the fingerprint to the recording.
    private getRecordingCandidates(acoustIdResults: AcoustIdResult[]): RecordingCandidate[] {
        const candidates: RecordingCandidate[] = acoustIdResults
            .filter((result) => result.score >= TrackIdentifier.minimumScore)
            .flatMap((result) =>
                result.recordings.map((recording) => ({
                    recordingId: recording.recordingId,
                    acoustId: result.acoustId,
                    score: result.score,
                    sources: recording.sources,
                })),
            )
            .sort((a, b) => (a.score !== b.score ? b.score - a.score : b.sources - a.sources));

        return candidates.filter(
            (candidate, index) => candidates.findIndex((other) => other.recordingId === candidate.recordingId) === index,
        );
    }

    // The tags every release on the track's album agrees on, e.g. not the barcode when it is on several editions of the album.
    // Without an album to go by, what all releases agree on: e.g. the album, when they are its editions.
    private getAgreedRelease(releases: ReleaseMatch[], album: string): ITagPatch {
        const candidates: ReleaseMatch[] = this.isNullOrEmpty(album)
            ? releases
            : releases.filter((release) => this.isOnAlbum(TagPatchReader.text(release.tags.album), album));
        const agreed: ITagPatch = {};

        if (candidates.length === 0) {
            return agreed;
        }

        for (const [key, value] of Object.entries(candidates[0].tags) as [keyof ITagPatch, unknown][]) {
            if (candidates.every((candidate) => this.isEqual(candidate.tags[key], value))) {
                (agreed as Record<string, unknown>)[key] = value;
            }
        }

        // Editions may agree on the track number, but not on the number of tracks.
        for (const key of ['track', 'disk'] as const) {
            const pair: ITagNumberPair = this.getAgreedNumberPair(candidates.map((candidate) => candidate.tags[key]));

            if (!(key in agreed) && Object.keys(pair).length > 0) {
                agreed[key] = pair;
            }
        }

        return agreed;
    }

    private getAgreedNumberPair(pairs: (ITagNumberPair | null | undefined)[]): ITagNumberPair {
        const agreed: ITagNumberPair = {};

        for (const key of ['no', 'of'] as const) {
            const value: number | null | undefined = pairs[0]?.[key];

            if (value !== undefined && pairs.every((pair) => pair?.[key] === value)) {
                agreed[key] = value;
            }
        }

        return agreed;
    }

    private isEqual(a: unknown, b: unknown): boolean {
        return JSON.stringify(a) === JSON.stringify(b);
    }

    private isOnAlbum(releaseTitle: string | undefined, album: string): boolean {
        return this.normalize(releaseTitle ?? '') === this.normalize(album);
    }

    private normalize(text: string): string {
        return text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
    }

    private isNullOrEmpty(text: string | null | undefined): boolean {
        return text === undefined || text === null || text.trim() === '';
    }
}
