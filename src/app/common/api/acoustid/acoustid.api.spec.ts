import { AcoustIdApi } from './acoustid.api';
import { AcoustIdRecording, AcoustIdResult } from './acoustid-result';
import { SensitiveInformation } from '../../application/sensitive-information';

describe('AcoustIdApi', () => {
    let fetchMock: jest.Mock;
    let originalFetch: typeof fetch;

    function respondWith(body: unknown, status: number = 200): void {
        fetchMock.mockResolvedValue({ status: status, json: () => Promise.resolve(body) });
    }

    beforeEach(() => {
        originalFetch = global.fetch;
        fetchMock = jest.fn();
        global.fetch = fetchMock;
        jest.replaceProperty(SensitiveInformation, 'acoustIdApiKey', 'test-key');
    });

    afterEach(() => {
        global.fetch = originalFetch;
        jest.restoreAllMocks();
    });

    describe('lookupAsync', () => {
        it('should post the fingerprint, rounded duration and application key, asking for recording ids', async () => {
            // Arrange
            respondWith({ status: 'ok', results: [] });
            const api = new AcoustIdApi();

            // Act
            await api.lookupAsync('AQADtFoi', 215.6);

            // Assert
            expect(fetchMock).toHaveBeenCalledTimes(1);
            const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
            expect(url).toEqual('https://api.acoustid.org/v2/lookup');
            expect(init.method).toEqual('POST');
            const body = new URLSearchParams(init.body as string);
            expect(body.get('client')).toEqual('test-key');
            expect(body.get('duration')).toEqual('216');
            expect(body.get('fingerprint')).toEqual('AQADtFoi');
            expect(body.get('meta')).toEqual('recordingids sources');
        });

        it('should return the results with their recordings and how many submissions link them', async () => {
            // Arrange
            respondWith({
                status: 'ok',
                results: [
                    { id: 'acoustid-1', score: 0.97, recordings: [{ id: 'recording-1', sources: 102 }, { id: 'recording-2' }] },
                    { id: 'acoustid-2', score: 0.42 },
                ],
            });
            const api = new AcoustIdApi();

            // Act
            const results: AcoustIdResult[] = await api.lookupAsync('AQADtFoi', 200);

            // Assert
            expect(results).toEqual([
                new AcoustIdResult('acoustid-1', 0.97, [
                    new AcoustIdRecording('recording-1', 102),
                    new AcoustIdRecording('recording-2', 0),
                ]),
                new AcoustIdResult('acoustid-2', 0.42, []),
            ]);
        });

        it('should return no results when AcoustID knows no match', async () => {
            // Arrange
            respondWith({ status: 'ok', results: [] });
            const api = new AcoustIdApi();

            // Act
            const results: AcoustIdResult[] = await api.lookupAsync('AQADtFoi', 200);

            // Assert
            expect(results).toEqual([]);
        });

        it('should reject with the message AcoustID gives on an error', async () => {
            // Arrange
            respondWith({ status: 'error', error: { code: 4, message: 'invalid API key' } }, 400);
            const api = new AcoustIdApi();

            // Act & Assert
            await expect(api.lookupAsync('AQADtFoi', 200)).rejects.toThrow('AcoustID lookup failed (HTTP 400): invalid API key');
        });

        it('should reject without calling AcoustID when no application key is configured', async () => {
            // Arrange
            jest.replaceProperty(SensitiveInformation, 'acoustIdApiKey', '');
            const api = new AcoustIdApi();

            // Act & Assert
            await expect(api.lookupAsync('AQADtFoi', 200)).rejects.toThrow('No AcoustID API key is configured');
            expect(fetchMock).not.toHaveBeenCalled();
        });
    });
});
