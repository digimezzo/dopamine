import { Injectable } from '@angular/core';
import { SensitiveInformation } from '../../application/sensitive-information';
import { StringUtils } from '../../utils/string-utils';
import { AcoustIdRecording, AcoustIdResult } from './acoustid-result';

interface AcoustIdLookupResponse {
    status: 'ok' | 'error';
    error?: { code: number; message: string };
    results?: { id: string; score: number; recordings?: { id: string; sources?: number }[] }[];
}

@Injectable()
export class AcoustIdApi {
    // https://acoustid.org/webservice#lookup
    private static readonly lookupUrl: string = 'https://api.acoustid.org/v2/lookup';

    public async lookupAsync(fingerprint: string, durationInSeconds: number): Promise<AcoustIdResult[]> {
        if (StringUtils.isNullOrWhiteSpace(SensitiveInformation.acoustIdApiKey)) {
            throw new Error('No AcoustID API key is configured');
        }

        // POST, because a fingerprint is too long to send in a URL comfortably.
        const response: Response = await fetch(AcoustIdApi.lookupUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                client: SensitiveInformation.acoustIdApiKey,
                duration: Math.round(durationInSeconds).toString(),
                fingerprint: fingerprint,
                meta: 'recordingids sources',
                format: 'json',
            }).toString(),
        });

        const lookupResponse: AcoustIdLookupResponse = (await response.json()) as AcoustIdLookupResponse;

        if (lookupResponse.status !== 'ok') {
            throw new Error(`AcoustID lookup failed (HTTP ${response.status}): ${lookupResponse.error?.message ?? 'unknown error'}`);
        }

        return (lookupResponse.results ?? []).map(
            (result) =>
                new AcoustIdResult(
                    result.id,
                    result.score,
                    (result.recordings ?? []).map((recording) => new AcoustIdRecording(recording.id, recording.sources ?? 0)),
                ),
        );
    }
}
