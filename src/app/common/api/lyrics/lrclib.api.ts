import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { StringUtils } from '../../utils/string-utils';
import { ILyricsApi } from './i-lyrics.api';
import { Lyrics } from './lyrics';

export interface LrcLibRecord {
    id?: number;
    trackName?: string;
    artistName?: string;
    albumName?: string;
    duration?: number;
    instrumental?: boolean;
    plainLyrics?: string | null;
    syncedLyrics?: string | null;
}

export interface LrcLibQuery {
    track: string;
    artist: string;
    album?: string;
    duration?: number;
}

export interface LrcLibMatch {
    candidate: LrcLibRecord;
    score: number;
}

@Injectable()
export class LrcLibApi implements ILyricsApi {
    private static readonly baseUrl: string = 'https://lrclib.net/api';
    // Browser/Electron XHR blocks User-Agent; LRCLIB documents Lrclib-Client for client identification.
    private static readonly headers: HttpHeaders = new HttpHeaders({
        'Lrclib-Client': 'Dopamine/3.0.12 (https://github.com/digimezzo/dopamine)',
    });

    private static readonly bracketedTagsRegex: RegExp =
        /\([^)]*\)|\[[^\]]*\]|【[^】]*】|「[^」]*」|『[^』]*』|〈[^〉]*〉|《[^》]*》/g;
    private static readonly trailingFeatureRegex: RegExp = /\s+(?:feat\.?|ft\.?|featuring)\s+.*$/i;
    private static readonly specialLatinMap: Record<string, string> = {
        ı: 'i',
        ß: 'ss',
        æ: 'ae',
        œ: 'oe',
        ø: 'o',
        ł: 'l',
        đ: 'd',
    };

    public readonly sourceName: string = 'LRCLIB';

    public constructor(private httpClient: HttpClient) {}

    public static normalize(value: string = ''): string {
        const nfkc = value.replace(/^\uFEFF/, '').trim().normalize('NFKC');
        if (nfkc.length === 0) {
            return '';
        }

        const stripped = nfkc.replace(LrcLibApi.bracketedTagsRegex, ' ').replace(LrcLibApi.trailingFeatureRegex, '').trim();
        const base = stripped.length > 0 ? stripped : nfkc;

        return base
            .toLowerCase()
            .replace(/[ıßæœøłđ]/g, (ch) => LrcLibApi.specialLatinMap[ch] ?? ch)
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .normalize('NFC')
            .replace(/[^\p{L}\p{N}\s]/gu, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    public static similarity(a: string, b: string): number {
        const s1 = LrcLibApi.normalize(a);
        const s2 = LrcLibApi.normalize(b);

        if (s1.length === 0 || s2.length === 0) {
            return 0;
        }

        if (s1 === s2) {
            return 1;
        }

        if (s1.length < 2 || s2.length < 2) {
            if (s1.includes(s2) || s2.includes(s1)) {
                return (2 * Math.min(s1.length, s2.length)) / (s1.length + s2.length);
            }

            return 0;
        }

        const bigrams = new Map<string, number>();
        for (let i = 0; i < s1.length - 1; i++) {
            const bg = s1.slice(i, i + 2);
            bigrams.set(bg, (bigrams.get(bg) ?? 0) + 1);
        }

        let hits = 0;
        for (let i = 0; i < s2.length - 1; i++) {
            const bg = s2.slice(i, i + 2);
            const count = bigrams.get(bg) ?? 0;
            if (count > 0) {
                bigrams.set(bg, count - 1);
                hits++;
            }
        }

        return (2 * hits) / (s1.length - 1 + (s2.length - 1));
    }

    public static scoreCandidate(query: LrcLibQuery, candidate: LrcLibRecord): number {
        let weightSum = 0.6;
        let score = 0.6 * LrcLibApi.similarity(query.track, candidate.trackName ?? '');

        if (!StringUtils.isNullOrWhiteSpace(query.artist)) {
            weightSum += 0.3;
            score += 0.3 * LrcLibApi.similarity(query.artist, candidate.artistName ?? '');
        }

        if (!StringUtils.isNullOrWhiteSpace(query.album) && !StringUtils.isNullOrWhiteSpace(candidate.albumName)) {
            weightSum += 0.05;
            score += 0.05 * LrcLibApi.similarity(query.album!, candidate.albumName!);
        }

        if (query.duration !== undefined && query.duration > 0 && candidate.duration !== undefined && candidate.duration > 0) {
            weightSum += 0.05;
            const diff = Math.abs(query.duration - candidate.duration);
            score += 0.05 * Math.max(0, 1 - diff / 15);
        }

        let normalizedScore = score / weightSum;
        if (!StringUtils.isNullOrWhiteSpace(candidate.syncedLyrics ?? undefined)) {
            normalizedScore = Math.min(1, normalizedScore + 0.02);
        }

        return Number(normalizedScore.toFixed(4));
    }

    public static pickBestMatch(query: LrcLibQuery, candidates: LrcLibRecord[], minScore: number = 0.45): LrcLibMatch | undefined {
        if (!Array.isArray(candidates) || candidates.length === 0) {
            return undefined;
        }

        let best: LrcLibMatch | undefined;

        for (const candidate of candidates) {
            const hasSynced = !StringUtils.isNullOrWhiteSpace(candidate.syncedLyrics ?? undefined);
            const hasPlain = !StringUtils.isNullOrWhiteSpace(candidate.plainLyrics ?? undefined);
            if (!hasSynced && !hasPlain) {
                continue;
            }

            const score = LrcLibApi.scoreCandidate(query, candidate);
            if (score >= minScore && (best === undefined || score > best.score)) {
                best = { candidate, score };
            }
        }

        return best;
    }

    public async getLyricsAsync(
        artist: string,
        title: string,
        album: string = '',
        durationInSeconds: number = 0,
    ): Promise<Lyrics> {
        if (StringUtils.isNullOrWhiteSpace(artist) || StringUtils.isNullOrWhiteSpace(title)) {
            return Lyrics.empty();
        }

        const exactRecord = await this.tryExactLookupAsync(artist, title, album, durationInSeconds);
        const exactLyrics = this.toLyrics(exactRecord);
        if (!StringUtils.isNullOrWhiteSpace(exactLyrics.text)) {
            return exactLyrics;
        }

        const candidates = await this.searchCandidatesAsync(artist, title);
        const bestMatch = LrcLibApi.pickBestMatch(
            {
                track: title,
                artist,
                album,
                duration: durationInSeconds,
            },
            candidates,
            0.45,
        );

        return this.toLyrics(bestMatch?.candidate);
    }

    private async tryExactLookupAsync(
        artist: string,
        title: string,
        album: string,
        durationInSeconds: number,
    ): Promise<LrcLibRecord | undefined> {
        const params = new URLSearchParams({
            track_name: title,
            artist_name: artist,
        });

        if (!StringUtils.isNullOrWhiteSpace(album)) {
            params.set('album_name', album);
        }

        if (durationInSeconds > 0) {
            params.set('duration', String(Math.round(durationInSeconds)));
        }

        const url = `${LrcLibApi.baseUrl}/get?${params.toString()}`;

        try {
            return await this.httpClient.get<LrcLibRecord>(url, { headers: LrcLibApi.headers }).toPromise();
        } catch (err: unknown) {
            if ((err as { status?: number })?.status === 404) {
                return undefined;
            }

            throw err;
        }
    }

    private async searchCandidatesAsync(artist: string, title: string): Promise<LrcLibRecord[]> {
        const structuredParams = new URLSearchParams({
            track_name: title,
            artist_name: artist,
        });

        const structuredResults = await this.httpClient
            .get<LrcLibRecord[]>(`${LrcLibApi.baseUrl}/search?${structuredParams.toString()}`, { headers: LrcLibApi.headers })
            .toPromise();

        if (Array.isArray(structuredResults) && structuredResults.length > 0) {
            return structuredResults;
        }

        const normalizedCombined = `${LrcLibApi.normalize(title)} ${LrcLibApi.normalize(artist)}`.trim();
        const normalizedQuery = normalizedCombined.length > 0 ? normalizedCombined : `${title} ${artist}`.trim();
        const fallbackParams = new URLSearchParams({ q: normalizedQuery });
        const fallbackResults = await this.httpClient
            .get<LrcLibRecord[]>(`${LrcLibApi.baseUrl}/search?${fallbackParams.toString()}`, { headers: LrcLibApi.headers })
            .toPromise();

        return Array.isArray(fallbackResults) ? fallbackResults : [];
    }

    private toLyrics(record: LrcLibRecord | undefined): Lyrics {
        if (record == undefined) {
            return Lyrics.empty();
        }

        if (!StringUtils.isNullOrWhiteSpace(record.syncedLyrics ?? undefined)) {
            return new Lyrics(this.sourceName, record.syncedLyrics!, true);
        }

        if (!StringUtils.isNullOrWhiteSpace(record.plainLyrics ?? undefined)) {
            return new Lyrics(this.sourceName, record.plainLyrics!, false);
        }

        return Lyrics.empty();
    }
}
