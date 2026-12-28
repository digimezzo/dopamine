import { IMock, It, Mock, Times } from 'typemoq';
import { Logger } from '../../common/logger';
import { SettingsMock } from '../../testing/settings-mock';
import { DownloadProvider } from './download-provider';
import { DownloadService } from './download.service';
import { FanartDownloadProvider } from './fanart-download.provider';
import { LastfmDownloadProvider } from './lastfm-download.provider';
import { OnlineArtist } from './online-artist';
import { WikipediaDownloadProvider } from './wikipedia-download.provider';

describe('DownloadService', () => {
    let lastfmDownloadProviderMock: IMock<LastfmDownloadProvider>;
    let backupProviderMock: IMock<Required<DownloadProvider>>;
    let fanartDownloadProviderMock: IMock<FanartDownloadProvider>;
    let loggerMock: IMock<Logger>;
    let wikipediaDownloadProviderMock: IMock<WikipediaDownloadProvider>;
    let settingsMock: SettingsMock;

    function createArtist(biography: string, musicBrainzId: string = ''): OnlineArtist {
        return { name: 'Artist', url: '', musicBrainzId, biography, source: 'Test' };
    }

    function createService(): DownloadService {
        return new DownloadService(
            lastfmDownloadProviderMock.object,
            wikipediaDownloadProviderMock.object,
            fanartDownloadProviderMock.object,
            settingsMock,
            loggerMock.object,
        );
    }

    // There is only one real provider for now, so add a second one to test the backup behavior.
    function createServiceWithBackup(): DownloadService {
        const service: DownloadService = createService();
        (service as any).providers = [lastfmDownloadProviderMock.object, backupProviderMock.object];

        return service;
    }

    beforeEach(() => {
        lastfmDownloadProviderMock = Mock.ofType(LastfmDownloadProvider);
        backupProviderMock = Mock.ofType<Required<DownloadProvider>>();
        fanartDownloadProviderMock = Mock.ofType(FanartDownloadProvider);
        fanartDownloadProviderMock.setup((x) => x.isAvailable()).returns(() => true);
        lastfmDownloadProviderMock.setup((x) => x.isAvailable()).returns(() => true);
        backupProviderMock.setup((x) => x.isAvailable()).returns(() => true);
        loggerMock = Mock.ofType<Logger>();
        wikipediaDownloadProviderMock = Mock.ofType(WikipediaDownloadProvider);
        settingsMock = new SettingsMock();
        settingsMock.downloadArtistInformation = true;
    });

    it('should prefer a localized biography of a later provider over an English one', async () => {
        const german: OnlineArtist = createArtist('German biography');
        lastfmDownloadProviderMock
            .setup((x) => x.getArtistAsync('Artist', true, 'EN'))
            .returns(() => Promise.resolve(createArtist('English')));
        backupProviderMock.setup((x) => x.getArtistAsync('Artist', true, 'DE')).returns(() => Promise.resolve(german));

        expect(await createServiceWithBackup().getArtistAsync('Artist', 'DE')).toBe(german);
    });

    describe('getSimilarArtistsAsync', () => {
        const similarArtists = [{ name: 'Similar', url: '', musicBrainzId: '', source: 'Test' }];

        it('should fall back to the next provider when the first one has none', async () => {
            lastfmDownloadProviderMock.setup((x) => x.getSimilarArtistsAsync('Artist')).returns(() => Promise.resolve([]));
            backupProviderMock.setup((x) => x.getSimilarArtistsAsync('Artist')).returns(() => Promise.resolve(similarArtists));

            expect(await createServiceWithBackup().getSimilarArtistsAsync('Artist')).toEqual(similarArtists);
        });

        it('should not ask any provider when downloading artist information is disabled', async () => {
            settingsMock.downloadArtistInformation = false;

            expect(await createService().getSimilarArtistsAsync('Artist')).toEqual([]);
            lastfmDownloadProviderMock.verify((x) => x.getSimilarArtistsAsync(It.isAny()), Times.never());
        });
    });

    describe('getArtistImageUrlsAsync', () => {
        it('should return the images of a provider which supports them, even without a Last.fm key', async () => {
            lastfmDownloadProviderMock.reset();
            lastfmDownloadProviderMock.setup((x) => x.isAvailable()).returns(() => false);
            fanartDownloadProviderMock.setup((x) => x.getArtistImageUrlsAsync('Artist', 'id')).returns(() => Promise.resolve(['url']));

            expect(await createService().getArtistImageUrlsAsync('Artist', 'id')).toEqual(['url']);
        });

        it('should return an empty list when no provider has images', async () => {
            fanartDownloadProviderMock.setup((x) => x.getArtistImageUrlsAsync('Artist', '')).returns(() => Promise.resolve([]));

            expect(await createService().getArtistImageUrlsAsync('Artist', '')).toEqual([]);
        });
    });

    describe('unavailable providers', () => {
        beforeEach(() => {
            lastfmDownloadProviderMock.reset();
            lastfmDownloadProviderMock.setup((x) => x.isAvailable()).returns(() => false);
        });

        it('should not be asked for anything', async () => {
            const service: DownloadService = createService();

            expect(await service.getArtistAsync('Artist', 'EN')).toBeUndefined();
            expect(await service.getArtistMusicBrainzIdAsync('Artist')).toEqual('');
            expect(await service.getAlbumArtworkUrlAsync('Artist', 'Album')).toEqual('');
            lastfmDownloadProviderMock.verify((x) => x.getArtistAsync(It.isAny(), It.isAny(), It.isAny()), Times.never());
            lastfmDownloadProviderMock.verify((x) => x.getAlbumArtworkUrlAsync(It.isAny(), It.isAny()), Times.never());
        });

        it('should not stop other providers from being asked', async () => {
            backupProviderMock.setup((x) => x.getAlbumArtworkUrlAsync('Artist', 'Album')).returns(() => Promise.resolve('url'));

            expect(await createServiceWithBackup().getAlbumArtworkUrlAsync('Artist', 'Album')).toEqual('url');
        });
    });

    describe('getArtistAsync', () => {
        it('should not ask any provider when downloading artist information is disabled', async () => {
            settingsMock.downloadArtistInformation = false;

            expect(await createServiceWithBackup().getArtistAsync('Artist', 'EN')).toBeUndefined();
            lastfmDownloadProviderMock.verify((x) => x.getArtistAsync(It.isAny(), It.isAny(), It.isAny()), Times.never());
            backupProviderMock.verify((x) => x.getArtistAsync(It.isAny(), It.isAny(), It.isAny()), Times.never());
        });

        it('should return the artist with a localized biography', async () => {
            const artist: OnlineArtist = createArtist('German biography');
            lastfmDownloadProviderMock.setup((x) => x.getArtistAsync('Artist', true, 'DE')).returns(() => Promise.resolve(artist));

            expect(await createService().getArtistAsync('Artist', 'DE')).toBe(artist);
            lastfmDownloadProviderMock.verify((x) => x.getArtistAsync('Artist', true, 'EN'), Times.never());
        });

        it('should get the English biography when there is no localized one', async () => {
            const artist: OnlineArtist = createArtist('English biography');
            lastfmDownloadProviderMock
                .setup((x) => x.getArtistAsync('Artist', true, 'DE'))
                .returns(() => Promise.resolve(createArtist('')));
            lastfmDownloadProviderMock.setup((x) => x.getArtistAsync('Artist', true, 'EN')).returns(() => Promise.resolve(artist));

            expect(await createService().getArtistAsync('Artist', 'DE')).toBe(artist);
        });

        it('should ask only once when the language is English', async () => {
            lastfmDownloadProviderMock
                .setup((x) => x.getArtistAsync('Artist', true, 'EN'))
                .returns(() => Promise.resolve(createArtist('')));

            await createService().getArtistAsync('Artist', 'EN');

            lastfmDownloadProviderMock.verify((x) => x.getArtistAsync(It.isAnyString(), It.isAny(), It.isAnyString()), Times.once());
        });

        it('should prefer a backup provider that has a biography', async () => {
            const artist: OnlineArtist = createArtist('Backup biography');
            lastfmDownloadProviderMock
                .setup((x) => x.getArtistAsync('Artist', true, 'EN'))
                .returns(() => Promise.resolve(createArtist('')));
            backupProviderMock.setup((x) => x.getArtistAsync('Artist', true, 'EN')).returns(() => Promise.resolve(artist));

            expect(await createServiceWithBackup().getArtistAsync('Artist', 'EN')).toBe(artist);
        });

        it('should keep a result without biography when the backup provider fails', async () => {
            const artist: OnlineArtist = createArtist('');
            lastfmDownloadProviderMock.setup((x) => x.getArtistAsync('Artist', true, 'EN')).returns(() => Promise.resolve(artist));
            backupProviderMock.setup((x) => x.getArtistAsync('Artist', true, 'EN')).returns(() => Promise.reject(new Error('Failed')));

            expect(await createServiceWithBackup().getArtistAsync('Artist', 'EN')).toBe(artist);
        });
    });

    describe('getArtistMusicBrainzIdAsync', () => {
        it('should look up the exact artist name', async () => {
            lastfmDownloadProviderMock.setup((x) => x.getArtistMusicBrainzIdAsync('Artist')).returns(() => Promise.resolve('123'));

            expect(await createService().getArtistMusicBrainzIdAsync('Artist')).toEqual('123');
        });

        it('should return an empty string when the artist is not found', async () => {
            lastfmDownloadProviderMock.setup((x) => x.getArtistMusicBrainzIdAsync('Artist')).returns(() => Promise.resolve(''));

            expect(await createService().getArtistMusicBrainzIdAsync('Artist')).toEqual('');
        });
    });

    describe('getAlbumArtworkUrlAsync', () => {
        it('should use the backup provider when the first one has no artwork', async () => {
            lastfmDownloadProviderMock.setup((x) => x.getAlbumArtworkUrlAsync('Artist', 'Album')).returns(() => Promise.resolve(''));
            backupProviderMock.setup((x) => x.getAlbumArtworkUrlAsync('Artist', 'Album')).returns(() => Promise.resolve('url'));

            expect(await createServiceWithBackup().getAlbumArtworkUrlAsync('Artist', 'Album')).toEqual('url');
        });

        it('should use the backup provider when the first one fails', async () => {
            lastfmDownloadProviderMock
                .setup((x) => x.getAlbumArtworkUrlAsync('Artist', 'Album'))
                .returns(() => Promise.reject(new Error('Failed')));
            backupProviderMock.setup((x) => x.getAlbumArtworkUrlAsync('Artist', 'Album')).returns(() => Promise.resolve('url'));

            expect(await createServiceWithBackup().getAlbumArtworkUrlAsync('Artist', 'Album')).toEqual('url');
        });

        it('should throw when all providers fail', async () => {
            lastfmDownloadProviderMock
                .setup((x) => x.getAlbumArtworkUrlAsync('Artist', 'Album'))
                .returns(() => Promise.reject(new Error('Failed')));

            await expect(createService().getAlbumArtworkUrlAsync('Artist', 'Album')).rejects.toThrow('Failed');
        });
    });
});
