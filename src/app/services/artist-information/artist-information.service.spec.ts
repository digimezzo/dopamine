import { IMock, It, Mock, Times } from 'typemoq';
import { DateTime } from '../../common/date-time';
import { Logger } from '../../common/logger';
import { TrackModel } from '../track/track-model';
import { ArtistInformation } from './artist-information';
import { ArtistInformationFactory } from './artist-information-factory';
import { ArtistInformationService } from './artist-information.service';
import { TranslatorServiceBase } from '../translator/translator.service.base';
import { DownloadServiceBase } from '../download/download.service.base';
import { OnlineArtist, OnlineSimilarArtist } from '../download/online-artist';
import { ArtistInformationServiceBase } from './artist-information.service.base';
import { Track } from '../../data/entities/track';
import { DesktopBase } from '../../common/io/desktop.base';
import { OnlineArtistImageGetter } from './online-artist-image-getter';
import { SettingsMock } from '../../testing/settings-mock';

describe('ArtistInformationService', () => {
    let translatorServiceMock: IMock<TranslatorServiceBase>;
    let artistInformationFactoryMock: IMock<ArtistInformationFactory>;
    let onlineArtistImageGetterMock: IMock<OnlineArtistImageGetter>;
    let downloadServiceMock: IMock<DownloadServiceBase>;
    let loggerMock: IMock<Logger>;
    let dateTimeMock: IMock<DateTime>;
    let settingsMock: any;

    function createService(): ArtistInformationServiceBase {
        return new ArtistInformationService(
            translatorServiceMock.object,
            artistInformationFactoryMock.object,
            onlineArtistImageGetterMock.object,
            downloadServiceMock.object,
            loggerMock.object,
        );
    }

    let similarArtists: OnlineSimilarArtist[];

    function createSimilarArtist(name: string, musicBrainzId: string): OnlineSimilarArtist {
        return { name, url: `${name}Url`, musicBrainzId, source: 'Test' };
    }

    function createTrackModel(artist: string): TrackModel {
        const track: Track = new Track('path');
        track.artists = `;${artist};`;

        return new TrackModel(track, dateTimeMock.object, translatorServiceMock.object, settingsMock);
    }

    function createOnlineArtist(name: string, musicBrainzId: string, url: string, biography: string): OnlineArtist {
        return { name, musicBrainzId, url, biography, source: 'Test' };
    }

    function createTaylorSwift(biography: string): OnlineArtist {
        const artist: OnlineArtist = createOnlineArtist(
            'Taylor Swift',
            '20244d07-534f-4eff-b4d4-930878889970',
            'TaylorSwiftUrl',
            biography,
        );

        return artist;
    }

    function createArtistWithGermanBiography(): OnlineArtist {
        return createTaylorSwift('German biography');
    }

    function createArtistWithEnglishBiography(): OnlineArtist {
        return createTaylorSwift('English biography');
    }

    function createOliviaRodrigoArtist(): OnlineArtist {
        return createOnlineArtist('Olivia Rodrigo', '6925db17-f35e-42f3-a4eb-84ee6bf5d4b0', 'OliviaRodrigoUrl', 'English biography');
    }

    function createGracieAbramsArtist(): OnlineArtist {
        return createOnlineArtist('Gracie Abrams', 'f7441bc7-d7de-4813-a2fc-31a4033d396d', 'GracieAbramsUrl', 'English biography');
    }

    function createArtistInformation(biography: string, url: string, imageUrl: string): ArtistInformation {
        const desktopMock: IMock<DesktopBase> = Mock.ofType<DesktopBase>();

        return new ArtistInformation(desktopMock.object, 'Taylor Swift', url, imageUrl, biography);
    }

    beforeEach(() => {
        translatorServiceMock = Mock.ofType<TranslatorServiceBase>();
        artistInformationFactoryMock = Mock.ofType<ArtistInformationFactory>();
        onlineArtistImageGetterMock = Mock.ofType<OnlineArtistImageGetter>();
        downloadServiceMock = Mock.ofType<DownloadServiceBase>();
        similarArtists = [];
        downloadServiceMock.setup((x) => x.getSimilarArtistsAsync('Taylor Swift')).returns(() => Promise.resolve(similarArtists));
        loggerMock = Mock.ofType<Logger>();
        dateTimeMock = Mock.ofType<DateTime>();
        settingsMock = new SettingsMock();
    });

    describe('constructor', () => {
        it('should create', () => {
            // Arrange, Act
            const service: ArtistInformationServiceBase = createService();

            // Assert
            expect(service).toBeDefined();
        });
    });

    describe('getQuickArtistInformation', () => {
        it('should return empty ArtistInformation when track is undefined', () => {
            // Arrange
            const service: ArtistInformationServiceBase = createService();

            // Act
            const artist: ArtistInformation = service.getQuickArtistInformation(undefined);

            // Assert
            expect(artist.name).toEqual('');
            expect(artist.url).toEqual('');
            expect(artist.imageUrl).toEqual('');
            expect(artist.biography).toEqual('');
        });

        it('should return ArtistInformation containing artist name when track is not undefined', () => {
            // Arrange
            const trackModel: TrackModel = createTrackModel('Madonna');
            artistInformationFactoryMock
                .setup((x) => x.create('Madonna', '', '', ''))
                .returns(() => new ArtistInformation(undefined, 'Madonna', '', '', ''));
            const service: ArtistInformationServiceBase = createService();

            // Act
            const artist: ArtistInformation = service.getQuickArtistInformation(trackModel);

            // Assert
            expect(artist.name).toEqual('Madonna');
        });
    });

    describe('getArtistInformationAsync', () => {
        it('should return empty ArtistInformation when track is undefined', async () => {
            // Arrange
            const service: ArtistInformationServiceBase = createService();

            // Act
            const artist: ArtistInformation = await service.getArtistInformationAsync(undefined);

            // Assert
            expect(artist.name).toEqual('');
            expect(artist.url).toEqual('');
            expect(artist.imageUrl).toEqual('');
            expect(artist.biography).toEqual('');
        });

        it('should return empty ArtistInformation when track.rawFirstArtist is empty', async () => {
            // Arrange
            const service: ArtistInformationServiceBase = createService();
            const trackModel: TrackModel = createTrackModel('');

            // Act
            const artist: ArtistInformation = await service.getArtistInformationAsync(trackModel);

            // Assert
            expect(artist.name).toEqual('');
            expect(artist.url).toEqual('');
            expect(artist.imageUrl).toEqual('');
            expect(artist.biography).toEqual('');
        });

        it('should return non-empty ArtistInformation when the artist is found', async () => {
            // Arrange
            const service: ArtistInformationServiceBase = createService();
            const trackModel: TrackModel = createTrackModel('Taylor Swift');

            translatorServiceMock.setup((x) => x.get('language-code')).returns(() => 'DE');
            downloadServiceMock
                .setup((x) => x.getArtistAsync('Taylor Swift', 'DE'))
                .returns(() => Promise.resolve(createArtistWithGermanBiography()));

            onlineArtistImageGetterMock
                .setup((x) => x.getResizedArtistImageAsync('Taylor Swift', '20244d07-534f-4eff-b4d4-930878889970', 300))
                .returns(() => Promise.resolve('TaylorSwiftImageUrl'));

            artistInformationFactoryMock
                .setup((x) => x.create('Taylor Swift', 'TaylorSwiftUrl', 'TaylorSwiftImageUrl', 'German biography', 'Test'))
                .returns(() => createArtistInformation('German biography', 'TaylorSwiftUrl', 'TaylorSwiftImageUrl'));

            // Act
            const artist: ArtistInformation = await service.getArtistInformationAsync(trackModel);

            // Assert
            expect(artist.name).toEqual('Taylor Swift');
            expect(artist.url).toEqual('TaylorSwiftUrl');
            expect(artist.imageUrl).toEqual('TaylorSwiftImageUrl');
            expect(artist.biography).toEqual('German biography');
        });

        it('should return localized biography when available', async () => {
            // Arrange
            const service: ArtistInformationServiceBase = createService();
            const trackModel: TrackModel = createTrackModel('Taylor Swift');

            translatorServiceMock.setup((x) => x.get('language-code')).returns(() => 'DE');
            downloadServiceMock
                .setup((x) => x.getArtistAsync('Taylor Swift', 'DE'))
                .returns(() => Promise.resolve(createArtistWithGermanBiography()));

            onlineArtistImageGetterMock
                .setup((x) => x.getResizedArtistImageAsync('Taylor Swift', '20244d07-534f-4eff-b4d4-930878889970', 300))
                .returns(() => Promise.resolve('TaylorSwiftImageUrl'));

            artistInformationFactoryMock
                .setup((x) => x.create('Taylor Swift', 'TaylorSwiftUrl', 'TaylorSwiftImageUrl', 'German biography', 'Test'))
                .returns(() => createArtistInformation('German biography', 'TaylorSwiftUrl', 'TaylorSwiftImageUrl'));

            // Act
            const artist: ArtistInformation = await service.getArtistInformationAsync(trackModel);

            // Assert
            expect(artist.biography).toEqual('German biography');
        });

        it('should return only the artist name when the artist is not found', async () => {
            // Arrange
            const service: ArtistInformationServiceBase = createService();
            const trackModel: TrackModel = createTrackModel('Taylor Swift');
            translatorServiceMock.setup((x) => x.get('language-code')).returns(() => 'EN');
            downloadServiceMock.setup((x) => x.getArtistAsync('Taylor Swift', 'EN')).returns(() => Promise.resolve(undefined));
            artistInformationFactoryMock
                .setup((x) => x.create('Taylor Swift', '', '', ''))
                .returns(() => new ArtistInformation(undefined, 'Taylor Swift', '', '', ''));

            // Act
            const artist: ArtistInformation = await service.getArtistInformationAsync(trackModel);

            // Assert
            expect(artist.name).toEqual('Taylor Swift');
        });

        it('should return fanart artist image url when no error', async () => {
            // Arrange
            const service: ArtistInformationServiceBase = createService();
            const trackModel: TrackModel = createTrackModel('Taylor Swift');

            translatorServiceMock.setup((x) => x.get('language-code')).returns(() => 'EN');
            downloadServiceMock
                .setup((x) => x.getArtistAsync('Taylor Swift', 'EN'))
                .returns(() => Promise.resolve(createArtistWithEnglishBiography()));

            onlineArtistImageGetterMock
                .setup((x) => x.getResizedArtistImageAsync('Taylor Swift', '20244d07-534f-4eff-b4d4-930878889970', 300))
                .returns(() => Promise.resolve('TaylorSwiftImageUrl'));

            artistInformationFactoryMock
                .setup((x) => x.create('Taylor Swift', 'TaylorSwiftUrl', 'TaylorSwiftImageUrl', 'English biography', 'Test'))
                .returns(() => createArtistInformation('English biography', 'TaylorSwiftUrl', 'TaylorSwiftImageUrl'));

            // Act
            const artist: ArtistInformation = await service.getArtistInformationAsync(trackModel);

            // Assert
            expect(artist.imageUrl).toEqual('TaylorSwiftImageUrl');
        });

        it('should return empty artist image url when error', async () => {
            // Arrange
            const service: ArtistInformationServiceBase = createService();
            const trackModel: TrackModel = createTrackModel('Taylor Swift');

            translatorServiceMock.setup((x) => x.get('language-code')).returns(() => 'EN');
            downloadServiceMock
                .setup((x) => x.getArtistAsync('Taylor Swift', 'EN'))
                .returns(() => Promise.resolve(createArtistWithEnglishBiography()));

            onlineArtistImageGetterMock
                .setup((x) => x.getResizedArtistImageAsync('Taylor Swift', '20244d07-534f-4eff-b4d4-930878889970', 300))
                .throws(new Error('An error occurred'));

            artistInformationFactoryMock
                .setup((x) => x.create('Taylor Swift', 'TaylorSwiftUrl', '', 'English biography', 'Test'))
                .returns(() => createArtistInformation('English biography', 'TaylorSwiftUrl', ''));

            // Act
            const artist: ArtistInformation = await service.getArtistInformationAsync(trackModel);

            // Assert
            expect(artist.imageUrl).toEqual('');
        });

        function setupSimilarArtists(biographyArtist: OnlineArtist | undefined): ArtistInformationServiceBase {
            translatorServiceMock.setup((x) => x.get('language-code')).returns(() => 'EN');
            downloadServiceMock.setup((x) => x.getArtistAsync('Taylor Swift', 'EN')).returns(() => Promise.resolve(biographyArtist));
            artistInformationFactoryMock
                .setup((x) => x.create('Taylor Swift', '', '', ''))
                .returns(() => new ArtistInformation(undefined, 'Taylor Swift', '', '', ''));
            similarArtists = [createSimilarArtist('Olivia Rodrigo', 'olivia-id'), createSimilarArtist('Gracie Abrams', '')];

            return createService();
        }

        it('should return similar artists even when there is no biography', async () => {
            const service: ArtistInformationServiceBase = setupSimilarArtists(undefined);
            downloadServiceMock.setup((x) => x.getArtistMusicBrainzIdAsync('Gracie Abrams')).returns(() => Promise.resolve('gracie-id'));
            onlineArtistImageGetterMock
                .setup((x) => x.getArtistImageAsync('Olivia Rodrigo', 'olivia-id'))
                .returns(() => Promise.resolve('oliviaImage'));
            onlineArtistImageGetterMock
                .setup((x) => x.getArtistImageAsync('Gracie Abrams', 'gracie-id'))
                .returns(() => Promise.resolve('gracieImage'));

            const artist: ArtistInformation = await service.getArtistInformationAsync(createTrackModel('Taylor Swift'));

            expect(artist.similarArtists.map((x) => [x.name, x.url, x.imageUrl, x.source])).toEqual([
                ['Olivia Rodrigo', 'Olivia RodrigoUrl', 'oliviaImage', 'Test'],
                ['Gracie Abrams', 'Gracie AbramsUrl', 'gracieImage', 'Test'],
            ]);
            downloadServiceMock.verify((x) => x.getArtistMusicBrainzIdAsync('Olivia Rodrigo'), Times.never());
        });

        it('should keep a similar artist whose image cannot be retrieved', async () => {
            const service: ArtistInformationServiceBase = setupSimilarArtists(undefined);
            downloadServiceMock.setup((x) => x.getArtistMusicBrainzIdAsync('Gracie Abrams')).throws(new Error('An error occurred'));

            const artist: ArtistInformation = await service.getArtistInformationAsync(createTrackModel('Taylor Swift'));

            expect(artist.similarArtists.length).toEqual(2);
        });

        it('should keep the biography when similar artists cannot be retrieved', async () => {
            const service: ArtistInformationServiceBase = setupSimilarArtists(createArtistWithEnglishBiography());
            downloadServiceMock.reset();
            downloadServiceMock
                .setup((x) => x.getArtistAsync('Taylor Swift', 'EN'))
                .returns(() => Promise.resolve(createArtistWithEnglishBiography()));
            downloadServiceMock.setup((x) => x.getSimilarArtistsAsync('Taylor Swift')).returns(() => Promise.reject(new Error('Failed')));
            artistInformationFactoryMock
                .setup((x) => x.create('Taylor Swift', 'TaylorSwiftUrl', '', 'English biography', 'Test'))
                .returns(() => createArtistInformation('English biography', 'TaylorSwiftUrl', ''));

            const artist: ArtistInformation = await service.getArtistInformationAsync(createTrackModel('Taylor Swift'));

            expect(artist.biography).toEqual('English biography');
            expect(artist.hasSimilarArtists).toBeFalsy();
        });

        it('should return ArtistInformation from the download service when there is no cached artist information', async () => {
            // Arrange
            const service: ArtistInformationServiceBase = createService();
            const trackModel: TrackModel = createTrackModel('Taylor Swift');

            translatorServiceMock.setup((x) => x.get('language-code')).returns(() => 'DE');
            downloadServiceMock
                .setup((x) => x.getArtistAsync('Taylor Swift', 'DE'))
                .returns(() => Promise.resolve(createArtistWithGermanBiography()));

            onlineArtistImageGetterMock
                .setup((x) => x.getResizedArtistImageAsync('Taylor Swift', '20244d07-534f-4eff-b4d4-930878889970', 300))
                .returns(() => Promise.resolve('TaylorSwiftImageUrl'));

            artistInformationFactoryMock
                .setup((x) => x.create('Taylor Swift', 'TaylorSwiftUrl', 'TaylorSwiftImageUrl', 'German biography', 'Test'))
                .returns(() => createArtistInformation('German biography', 'TaylorSwiftUrl', 'TaylorSwiftImageUrl'));

            // Act
            const artist: ArtistInformation = await service.getArtistInformationAsync(trackModel);

            // Assert
            downloadServiceMock.verify((x) => x.getArtistAsync(trackModel.rawFirstArtist, 'DE'), Times.once());
            expect(artist.name).toEqual('Taylor Swift');
            expect(artist.url).toEqual('TaylorSwiftUrl');
            expect(artist.imageUrl).toEqual('TaylorSwiftImageUrl');
            expect(artist.biography).toEqual('German biography');
        });

        it('should return cached ArtistInformation when there is cached artist information and the artist has not changed', async () => {
            // Arrange
            const service: ArtistInformationServiceBase = createService();
            const trackModel: TrackModel = createTrackModel('Taylor Swift');

            translatorServiceMock.setup((x) => x.get('language-code')).returns(() => 'DE');
            downloadServiceMock
                .setup((x) => x.getArtistAsync('Taylor Swift', 'DE'))
                .returns(() => Promise.resolve(createArtistWithGermanBiography()));

            onlineArtistImageGetterMock
                .setup((x) => x.getResizedArtistImageAsync('Taylor Swift', '20244d07-534f-4eff-b4d4-930878889970', 300))
                .returns(() => Promise.resolve('TaylorSwiftImageUrl'));

            artistInformationFactoryMock
                .setup((x) => x.create('Taylor Swift', 'TaylorSwiftUrl', 'TaylorSwiftImageUrl', 'German biography', 'Test'))
                .returns(() => createArtistInformation('German biography', 'TaylorSwiftUrl', 'TaylorSwiftImageUrl'));
            await service.getArtistInformationAsync(trackModel);

            downloadServiceMock.reset();

            // Act
            const artist: ArtistInformation = await service.getArtistInformationAsync(trackModel);

            // Assert
            downloadServiceMock.verify((x) => x.getArtistAsync(It.isAny(), It.isAny()), Times.never());
            expect(artist.name).toEqual('Taylor Swift');
            expect(artist.url).toEqual('TaylorSwiftUrl');
            expect(artist.imageUrl).toEqual('TaylorSwiftImageUrl');
            expect(artist.biography).toEqual('German biography');
        });

        it('should return ArtistInformation from the download service when there is cached artist information and the artist has changed', async () => {
            // Arrange
            const service: ArtistInformationServiceBase = createService();
            const trackModel: TrackModel = createTrackModel('Taylor Swift');

            translatorServiceMock.setup((x) => x.get('language-code')).returns(() => 'DE');
            downloadServiceMock
                .setup((x) => x.getArtistAsync('Taylor Swift', 'DE'))
                .returns(() => Promise.resolve(createArtistWithGermanBiography()));

            onlineArtistImageGetterMock
                .setup((x) => x.getResizedArtistImageAsync('Taylor Swift', '20244d07-534f-4eff-b4d4-930878889970', 300))
                .returns(() => Promise.resolve('TaylorSwiftImageUrl'));

            artistInformationFactoryMock
                .setup((x) => x.create('Taylor Swift', 'TaylorSwiftUrl', 'TaylorSwiftImageUrl', 'German biography', 'Test'))
                .returns(() => createArtistInformation('German biography', 'TaylorSwiftUrl', 'TaylorSwiftImageUrl'));
            await service.getArtistInformationAsync(trackModel);

            const trackModel2: TrackModel = createTrackModel('Madonna');

            downloadServiceMock.reset();
            downloadServiceMock
                .setup((x) => x.getArtistAsync('Madonna', 'DE'))
                .returns(() => Promise.resolve(createArtistWithGermanBiography()));

            // Act
            const artist: ArtistInformation = await service.getArtistInformationAsync(trackModel2);

            // Assert
            downloadServiceMock.verify((x) => x.getArtistAsync(trackModel2.rawFirstArtist, 'DE'), Times.once());
            expect(artist.name).toEqual('Taylor Swift');
            expect(artist.url).toEqual('TaylorSwiftUrl');
            expect(artist.imageUrl).toEqual('TaylorSwiftImageUrl');
            expect(artist.biography).toEqual('German biography');
        });
    });
});
