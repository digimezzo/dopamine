import { Injectable } from '@angular/core';
import type { IArtistCredit, IMedium, IRecording, IRelation, IRelease } from 'musicbrainz-api';
import { AcoustIdApi } from '../../common/api/acoustid/acoustid.api';
import { AcoustIdResult } from '../../common/api/acoustid/acoustid-result';
import { MusicBrainzApi } from '../../common/api/musicbrainz/musicbrainz.api';
import { AudioFingerprint } from '../../common/audio/audio-fingerprint';
import { AudioFingerprinter } from '../../common/audio/audio-fingerprinter';
import { Logger } from '../../common/logger';
import { ImageProcessor } from '../../common/image-processor';
import { IdentifiedRecording, RecordingCredits } from './identified-recording';
import { ReleaseMatch } from './release-match';
import { TrackIdentification } from './track-identification';

interface RecordingCandidate {
    recordingId: string;
    acoustId: string;
    score: number;
    sources: number;
}

/**
 * Identifies a track by its sound: its AcoustID fingerprint gives the MusicBrainz recording, and that recording's releases.
 */
@Injectable()
export class TrackIdentifier {
    // AcoustID scores below this are rarely the same recording.
    public static readonly minimumScore: number = 0.5;
    // MusicBrainz allows one request per second: when the best recording is on no release matching the track's album,
    // look at no more than this many recordings for one that is.
    public static readonly maximumNumberOfRecordings: number = 3;
    private static readonly maximumNumberOfGenres: number = 3;

    // Recording-artist relation types, per tag. https://musicbrainz.org/relationships/artist-recording
    private static readonly recordingCredits: Partial<Record<keyof RecordingCredits, string[]>> = {
        conductors: ['conductor'],
        arrangers: ['arranger', 'instrument arranger', 'orchestrator', 'vocal arranger'],
        producers: ['producer'],
        engineers: ['engineer', 'audio', 'mastering', 'recording', 'sound'],
        mixers: ['mix'],
        remixers: ['remixer'],
    };

    // Work-artist relation types, per tag. https://musicbrainz.org/relationships/artist-work
    private static readonly workCredits: Partial<Record<keyof RecordingCredits, string[]>> = {
        composers: ['composer'],
        lyricists: ['lyricist'],
        writers: ['writer'],
    };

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

            if (this.isNullOrEmpty(album) || this.getReleasesOnAlbum(this.createReleaseMatches(recording), album).length > 0) {
                identified = { candidate: candidate, recording: recording };
                break;
            }
        }

        if (identified === undefined) {
            throw lastError;
        }

        const releases: ReleaseMatch[] = this.createReleaseMatches(identified.recording).sort((a, b) => this.compareReleases(a, b));

        return new TrackIdentification(
            this.createIdentifiedRecording(identified.recording, identified.candidate),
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

    private createIdentifiedRecording(recording: IRecording, candidate: RecordingCandidate): IdentifiedRecording {
        const relations: IRelation[] = recording.relations ?? [];
        const work = relations.find((relation) => relation.type === 'performance' && relation.work !== undefined)?.work;

        return new IdentifiedRecording(
            recording.id,
            candidate.acoustId,
            candidate.score,
            recording.title,
            this.getArtistNames(recording['artist-credit']),
            this.getArtistIds(recording['artist-credit']),
            [...(recording.genres ?? [])]
                .sort((a, b) => b.count - a.count)
                .slice(0, TrackIdentifier.maximumNumberOfGenres)
                .map((genre) => genre.name),
            [...(recording.isrcs ?? [])],
            work?.id ?? '',
            {
                composers: [],
                lyricists: [],
                writers: [],
                conductors: [],
                arrangers: [],
                producers: [],
                engineers: [],
                mixers: [],
                remixers: [],
                ...this.getCredits(relations, TrackIdentifier.recordingCredits),
                ...this.getCredits(work?.relations ?? [], TrackIdentifier.workCredits),
            },
        );
    }

    private getCredits(
        relations: IRelation[],
        relationTypes: Partial<Record<keyof RecordingCredits, string[]>>,
    ): Partial<RecordingCredits> {
        const credits: Partial<RecordingCredits> = {};

        for (const [tag, types] of Object.entries(relationTypes) as [keyof RecordingCredits, string[]][]) {
            const names: string[] = relations
                .filter((relation) => types.includes(relation.type) && relation.artist !== undefined)
                .map((relation) => (this.isNullOrEmpty(relation['target-credit']) ? relation.artist!.name : relation['target-credit']!));

            credits[tag] = [...new Set(names)];
        }

        return credits;
    }

    private createReleaseMatches(recording: IRecording): ReleaseMatch[] {
        return (recording.releases ?? []).map((release) => {
            const medium: IMedium | undefined = release.media?.[0];
            const track = medium?.tracks?.[0];
            const releaseGroup = release['release-group'];
            const hasAlbumArtists: boolean = (release['artist-credit'] ?? []).length > 0;
            const albumArtistCredits: IArtistCredit[] | undefined = hasAlbumArtists ? release['artist-credit'] : recording['artist-credit'];

            return {
                releaseId: release.id,
                releaseGroupId: releaseGroup?.id ?? '',
                releaseTrackId: track?.id ?? '',
                trackTitle: track?.title ?? recording.title,
                album: release.title,
                albumArtists: this.getArtistNames(albumArtistCredits),
                albumArtistIds: this.getArtistIds(albumArtistCredits),
                year: this.getYear(release.date),
                trackNumber: track?.position ?? 0,
                trackCount: medium?.['track-count'] ?? 0,
                discNumber: medium?.position ?? 0,
                releaseTypes: this.getReleaseTypes(release),
                releaseStatus: release.status ?? '',
                releaseCountry: release.country ?? '',
                releaseFormat: medium?.format ?? '',
                barcode: release.barcode ?? '',
            };
        });
    }

    private getAgreedRelease(releases: ReleaseMatch[], album: string): Partial<ReleaseMatch> {
        // Without an album to go by, only what all releases agree on: e.g. the album, when they are its editions.
        const candidates: ReleaseMatch[] = this.isNullOrEmpty(album) ? releases : this.getReleasesOnAlbum(releases, album);
        const agreed: Partial<ReleaseMatch> = {};

        if (candidates.length === 0) {
            return agreed;
        }

        for (const key of Object.keys(candidates[0]) as (keyof ReleaseMatch)[]) {
            const value = candidates[0][key];

            if (key !== 'trackTitle' && candidates.every((candidate) => JSON.stringify(candidate[key]) === JSON.stringify(value))) {
                (agreed as Record<string, unknown>)[key] = value;
            }
        }

        return agreed;
    }

    private getReleasesOnAlbum(releases: ReleaseMatch[], album: string): ReleaseMatch[] {
        return releases.filter((release) => this.normalize(release.album) === this.normalize(album));
    }

    private getArtistNames(artistCredits: IArtistCredit[] | undefined): string[] {
        return (artistCredits ?? []).map((credit) => credit.name);
    }

    private getArtistIds(artistCredits: IArtistCredit[] | undefined): string[] {
        return (artistCredits ?? []).map((credit) => credit.artist?.id).filter((id): id is string => !this.isNullOrEmpty(id));
    }

    private getYear(date: string | undefined): number {
        const year: number = parseInt(date?.substring(0, 4) ?? '', 10);

        return isNaN(year) ? 0 : year;
    }

    private getReleaseTypes(release: IRelease): string[] {
        const releaseGroup = release['release-group'];

        return [releaseGroup?.['primary-type'], ...(releaseGroup?.['secondary-types'] ?? [])].filter(
            (type): type is string => !this.isNullOrEmpty(type),
        );
    }

    private normalize(text: string): string {
        return text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
    }

    private isNullOrEmpty(text: string | null | undefined): boolean {
        return text === undefined || text === null || text.trim() === '';
    }

    // Official albums first, then EPs and singles, then compilations, live and other albums; then the earliest.
    private compareReleases(a: ReleaseMatch, b: ReleaseMatch): number {
        const rankA: number = this.getReleaseRank(a);
        const rankB: number = this.getReleaseRank(b);

        if (rankA !== rankB) {
            return rankA - rankB;
        }

        return (a.year > 0 ? a.year : Number.MAX_SAFE_INTEGER) - (b.year > 0 ? b.year : Number.MAX_SAFE_INTEGER);
    }

    private getReleaseRank(release: ReleaseMatch): number {
        const typeRank: number = release.releaseTypes.length > 1 ? 3 : ({ Album: 0, EP: 1, Single: 2 }[release.releaseTypes[0] ?? ''] ?? 3);
        const statusRank: number = release.releaseStatus === 'Official' || release.releaseStatus === '' ? 0 : 4;

        return statusRank + typeRank;
    }
}
