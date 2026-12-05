import fetch from 'node-fetch';
import { Mock } from 'typemoq';
import { DateTime } from '../../date-time';
import { LastfmApi } from './lastfm.api';

jest.mock('node-fetch', () => ({ __esModule: true, default: jest.fn() }));

describe('LastfmApi album requests', () => {
    it('passes the cancellation signal to the network request', async () => {
        const controller = new AbortController();
        const fetchMock = jest.mocked(fetch);
        let started!: () => void;
        const requestStarted = new Promise<void>((resolve) => (started = resolve));
        fetchMock.mockImplementation((_url, options) => {
            expect(options?.signal).toBe(controller.signal);
            started();
            return new Promise((_resolve, reject) => {
                controller.signal.addEventListener('abort', () => reject(controller.signal.reason));
            });
        });
        const api = new LastfmApi(Mock.ofType<DateTime>().object);

        const request = api.getAlbumInfoAsync('Artist', 'Album', false, 'EN', controller.signal);
        await requestStarted;
        controller.abort();
        await expect(request).rejects.toMatchObject({ name: 'AbortError' });
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });
});
