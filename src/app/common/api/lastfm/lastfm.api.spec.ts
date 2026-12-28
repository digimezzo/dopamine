import fetch from 'node-fetch';
import { IMock, It, Mock, Times } from 'typemoq';
import { SettingsMock } from '../../../testing/settings-mock';
import { DateTime } from '../../date-time';
import { Logger } from '../../logger';
import { LastfmApi } from './lastfm.api';

jest.mock('node-fetch', () => jest.fn());

describe('LastfmApi', () => {
    const fetchMock = fetch as unknown as jest.Mock;
    let loggerMock: IMock<Logger>;
    let api: LastfmApi;

    beforeEach(() => {
        fetchMock.mockReset();
        loggerMock = Mock.ofType<Logger>();
        const settingsMock = new SettingsMock();
        settingsMock.lastFmApiKey = 'secret-key';
        const dateTimeMock: IMock<DateTime> = Mock.ofType<DateTime>();
        dateTimeMock.setup((x) => x.convertDateToUnixTime(It.isAny())).returns(() => 0);
        api = new LastfmApi(dateTimeMock.object, settingsMock, loggerMock.object);
    });

    function respond(ok: boolean, status: number, json: () => Promise<unknown>): void {
        fetchMock.mockResolvedValue({ ok, status, statusText: 'Status text', json });
    }

    function verifyWarning(...parts: string[]): void {
        loggerMock.verify(
            (x) =>
                x.warn(
                    It.is<string>((message) => parts.every((part) => message.includes(part)) && !message.includes('secret-key')),
                    'LastfmApi',
                    'readResponseAsync',
                ),
            Times.once(),
        );
    }

    it('should log a failed request whose body is not JSON', async () => {
        respond(false, 503, () => Promise.reject(new Error('Not JSON')));

        await api.getArtistInfoAsync('Artist', true, 'EN');

        verifyWarning('artist.getInfo', '503');
    });

    it('should log the Last.fm error of a failed request', async () => {
        const message = 'Pro Required - The owner of this API key must have an active Pro subscription to call this method';
        respond(false, 403, () => Promise.resolve({ error: 33, message }));

        await api.getAlbumInfoAsync('Artist', 'Album', false, 'EN');

        verifyWarning('album.getInfo', 'Last.fm error 33', message);
    });

    it('should log a Last.fm error returned with a successful status', async () => {
        respond(true, 200, () => Promise.resolve({ error: 10, message: 'Invalid API key' }));

        await api.scrobbleTrackAsync('session', 'Artist', 'Title', '', new Date());

        verifyWarning('track.scrobble', '200', 'Invalid API key');
    });

    it('should read similar artists', async () => {
        respond(true, 200, () => Promise.resolve({ similarartists: { artist: [{ name: 'Similar', url: 'url', mbid: 'id' }] } }));

        const artists = await api.getSimilarArtistsAsync('Artist', true);

        expect(artists.map((x) => [x.name, x.url, x.musicBrainzId])).toEqual([['Similar', 'url', 'id']]);
        expect(fetchMock.mock.calls[0][0]).toContain('method=artist.getSimilar');
    });

    it('should not log a successful request', async () => {
        respond(true, 200, () => Promise.resolve({ session: { key: 'key' } }));

        await api.getMobileSessionAsync('user', 'password');

        loggerMock.verify((x) => x.warn(It.isAny(), It.isAny(), It.isAny()), Times.never());
    });

    it('should send every request over HTTPS', async () => {
        respond(false, 503, () => Promise.resolve({}));

        await api.getMobileSessionAsync('user', 'password');
        await api.getArtistInfoAsync('Artist', true, 'EN');
        await api.getSimilarArtistsAsync('Artist', true);
        await api.getAlbumInfoAsync('Artist', 'Album', false, 'EN');
        await api.scrobbleTrackAsync('session', 'Artist', 'Title', '', new Date());
        await api.updateTrackNowPlayingAsync('session', 'Artist', 'Title', '', 60);
        await api.loveTrackAsync('session', 'Artist', 'Title');
        await api.unloveTrackAsync('session', 'Artist', 'Title');

        const urls: string[] = fetchMock.mock.calls.map((call) => call[0]);

        expect(urls.length).toEqual(8);
        expect(urls.filter((url) => !url.startsWith('https://'))).toEqual([]);
    });
});
