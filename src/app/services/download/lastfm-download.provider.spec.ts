import { IMock, Mock } from 'typemoq';
import { LastfmAlbum } from '../../common/api/lastfm/lastfm-album';
import { LastfmApi } from '../../common/api/lastfm/lastfm.api';
import { LastfmArtist } from '../../common/api/lastfm/lastfm-artist';
import { LastfmBiography } from '../../common/api/lastfm/lastfm-biography';
import { SettingsMock } from '../../testing/settings-mock';
import { LastfmDownloadProvider } from './lastfm-download.provider';
import { OnlineArtist } from './online-artist';

describe('LastfmDownloadProvider', () => {
    let lastfmApiMock: IMock<LastfmApi>;
    let settingsMock: SettingsMock;
    let provider: LastfmDownloadProvider;

    beforeEach(() => {
        lastfmApiMock = Mock.ofType<LastfmApi>();
        settingsMock = new SettingsMock();
        provider = new LastfmDownloadProvider(lastfmApiMock.object, settingsMock);
    });

    it.each(['', '   ', undefined])('should not be available with API key "%s"', (apiKey) => {
        settingsMock.lastFmApiKey = apiKey as string;

        expect(provider.isAvailable()).toBeFalsy();
    });

    it('should be available with an API key', () => {
        settingsMock.lastFmApiKey = 'key';

        expect(provider.isAvailable()).toBeTruthy();
    });

    it('should map a Last.fm artist', async () => {
        const biography = new LastfmBiography();
        biography.content = 'Biography';
        const lastfmArtist = new LastfmArtist();
        lastfmArtist.name = 'Artist';
        lastfmArtist.url = 'url';
        lastfmArtist.musicBrainzId = '123';
        lastfmArtist.biography = biography;
        lastfmApiMock.setup((x) => x.getArtistInfoAsync('Artist', true, 'EN')).returns(() => Promise.resolve(lastfmArtist));

        const artist: OnlineArtist | undefined = await provider.getArtistAsync('Artist', true, 'EN');

        expect(artist).toEqual({
            name: 'Artist',
            url: 'url',
            musicBrainzId: '123',
            biography: 'Biography',
            source: 'Last.fm',
        });
    });

    it('should return undefined when Last.fm does not return an artist', async () => {
        lastfmApiMock.setup((x) => x.getArtistInfoAsync('Artist', true, 'EN')).returns(() => Promise.resolve(new LastfmArtist()));

        expect(await provider.getArtistAsync('Artist', true, 'EN')).toBeUndefined();
    });

    it('should map similar Last.fm artists', async () => {
        const similarArtist = new LastfmArtist();
        similarArtist.name = 'Similar';
        similarArtist.url = 'url';
        lastfmApiMock.setup((x) => x.getSimilarArtistsAsync('Artist', true)).returns(() => Promise.resolve([similarArtist]));

        expect(await provider.getSimilarArtistsAsync('Artist')).toEqual([
            { name: 'Similar', url: 'url', musicBrainzId: '', source: 'Last.fm' },
        ]);
    });

    it('should return the largest album image', async () => {
        const lastfmAlbum = new LastfmAlbum();
        lastfmAlbum.imageSmall = 'small';
        lastfmAlbum.imageMega = 'mega';
        lastfmApiMock.setup((x) => x.getAlbumInfoAsync('Artist', 'Album', false, 'EN')).returns(() => Promise.resolve(lastfmAlbum));

        expect(await provider.getAlbumArtworkUrlAsync('Artist', 'Album')).toEqual('mega');
    });

    it('should return an empty string when there is no album image', async () => {
        lastfmApiMock.setup((x) => x.getAlbumInfoAsync('Artist', 'Album', false, 'EN')).returns(() => Promise.resolve(new LastfmAlbum()));

        expect(await provider.getAlbumArtworkUrlAsync('Artist', 'Album')).toEqual('');
    });
});
