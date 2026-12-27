import { Subscription } from 'rxjs';
import { IMock, It, Mock, Times } from 'typemoq';
import { Constants } from '../../common/application/constants';
import { DateTime } from '../../common/date-time';
import { ImageProcessor } from '../../common/image-processor';
import { Logger } from '../../common/logger';
import { IFileMetadata } from '../../common/metadata/i-file-metadata';
import { SettingsBase } from '../../common/settings/settings.base';
import { MockCreator } from '../../testing/mock-creator';
import { AlbumArtworkGetter } from '../indexing/album-artwork-getter';
import { TrackModel } from '../track/track-model';
import { CachedAlbumArtworkGetter } from './cached-album-artwork-getter';
import { MetadataService } from './metadata.service';
import { FileMetadataFactory } from '../../common/metadata/file-metadata.factory';
import { TrackRepositoryBase } from '../../data/repositories/track-repository.base';
import { FileAccessBase } from '../../common/io/file-access.base';
import { TranslatorServiceBase } from '../translator/translator.service.base';
import { Track } from '../../data/entities/track';
import { RatingBackupService } from '../rating-backup/rating-backup.service';

class FileMetadataImplementation implements IFileMetadata {
    public path!: string;
    public bitRate!: number;
    public sampleRate!: number;
    public durationInMilliseconds!: number;
    public title!: string;
    public album!: string;
    public albumArtists!: string[];
    public artists!: string[];
    public genres!: string[];
    public comment!: string;
    public grouping!: string;
    public year!: number;
    public trackNumber!: number;
    public trackCount!: number;
    public discNumber!: number;
    public discCount!: number;
    public lyrics!: string;
    public picture!: Buffer;
    public rating!: number;
    public composers!: string[];
    public conductor!: string;
    public beatsPerMinute!: number;
    public replayGainTrackGain!: number;
    public replayGainTrackPeak!: number;
    public replayGainAlbumGain!: number;
    public replayGainAlbumPeak!: number;

    public isSaved: boolean = false;

    public save(): Promise<void> {
        this.isSaved = true;

        return Promise.resolve();
    }

    public async loadAsync(): Promise<void> {}
}

describe('MetadataService', () => {
    let fileMetadataFactoryMock: IMock<FileMetadataFactory>;
    let trackRepositoryMock: IMock<TrackRepositoryBase>;
    let albumArtworkGetterMock: IMock<AlbumArtworkGetter>;
    let cachedAlbumArtworkGetterMock: IMock<CachedAlbumArtworkGetter>;
    let imageProcessorMock: IMock<ImageProcessor>;
    let loggerMock: IMock<Logger>;
    let fileAccessMock: IMock<FileAccessBase>;
    let settingsMock: IMock<SettingsBase>;
    let dateTimeMock: IMock<DateTime>;
    let translatorServiceMock: IMock<TranslatorServiceBase>;
    let ratingBackupServiceMock: IMock<RatingBackupService>;

    function createService(): MetadataService {
        return new MetadataService(
            fileMetadataFactoryMock.object,
            trackRepositoryMock.object,
            albumArtworkGetterMock.object,
            cachedAlbumArtworkGetterMock.object,
            imageProcessorMock.object,
            fileAccessMock.object,
            settingsMock.object,
            loggerMock.object,
            ratingBackupServiceMock.object,
        );
    }

    beforeEach(() => {
        fileMetadataFactoryMock = Mock.ofType<FileMetadataFactory>();
        trackRepositoryMock = Mock.ofType<TrackRepositoryBase>();
        albumArtworkGetterMock = Mock.ofType<AlbumArtworkGetter>();
        cachedAlbumArtworkGetterMock = Mock.ofType<CachedAlbumArtworkGetter>();
        imageProcessorMock = Mock.ofType<ImageProcessor>();
        loggerMock = Mock.ofType<Logger>();
        fileAccessMock = Mock.ofType<FileAccessBase>();
        settingsMock = Mock.ofType<SettingsBase>();
        dateTimeMock = Mock.ofType<DateTime>();
        translatorServiceMock = Mock.ofType<TranslatorServiceBase>();
        ratingBackupServiceMock = Mock.ofType<RatingBackupService>();

        fileAccessMock.setup((x) => x.getFileExtension('path1.mp3')).returns(() => '.mp3');
        fileAccessMock.setup((x) => x.getFileExtension('path1.ogg')).returns(() => '.ogg');
        fileAccessMock.setup((x) => x.getFileExtension('path1.opus')).returns(() => '.opus');
        fileAccessMock.setup((x) => x.getFileExtension('path1.flac')).returns(() => '.flac');
        fileAccessMock.setup((x) => x.getFileExtension('path1.OGG')).returns(() => '.OGG');
        fileAccessMock.setup((x) => x.getFileExtension('path2.wav')).returns(() => '.wav');
        ratingBackupServiceMock.setup((x) => x.backupTrackRatingAsync(It.isAny())).returns(async () => {});
        ratingBackupServiceMock.setup((x) => x.backupTrackLoveAsync(It.isAny())).returns(async () => {});
    });

    describe('constructor', () => {
        it('should create', () => {
            // Arrange

            // Act
            const service: MetadataService = createService();

            // Assert
            expect(service).toBeDefined();
        });
    });

    describe('createImageUrlAsync', () => {
        it('should create an empty image url if trackModel is undefined', async () => {
            // Arrange
            const service: MetadataService = createService();

            // Act
            const imageUrl: string = await service.createAlbumImageUrlAsync(undefined, 0);

            // Assert
            expect(imageUrl).toEqual(Constants.emptyImage);
        });

        it('should create an empty image url if file metadata could not be created and there is no cached album artwork', async () => {
            // Arrange
            const service: MetadataService = createService();
            const track: TrackModel = MockCreator.createTrackModelWithAlbumKey('path1', 'albumKey1');
            const fileMetaDataMock: any = {};
            fileMetadataFactoryMock.setup((x) => x.createAsync('path1')).returns(() => Promise.resolve(fileMetaDataMock));
            cachedAlbumArtworkGetterMock.setup((x) => x.getCachedAlbumArtworkPath('albumKey1')).returns(() => '');

            // Act
            const imageUrl: string = await service.createAlbumImageUrlAsync(track, 0);

            // Assert
            expect(imageUrl).toEqual(Constants.emptyImage);
        });

        it('should return cached album artwork if file metadata could not be created and there is cached album artwork', async () => {
            // Arrange
            const service: MetadataService = createService();
            const track: TrackModel = MockCreator.createTrackModelWithAlbumKey('path1', 'albumKey1');
            const fileMetaDataMock: any = {};
            fileMetadataFactoryMock.setup((x) => x.createAsync('path1')).returns(() => Promise.resolve(fileMetaDataMock));
            cachedAlbumArtworkGetterMock.setup((x) => x.getCachedAlbumArtworkPath('albumKey1')).returns(() => 'cachedAlbumArtworkPath1');
            fileAccessMock.setup((x) => x.pathExists('cachedAlbumArtworkPath1')).returns(() => true);

            // Act
            const imageUrl: string = await service.createAlbumImageUrlAsync(track, 0);

            // Assert
            expect(imageUrl).toEqual('file:///cachedAlbumArtworkPath1');
        });

        it('should create an empty image url if file metadata could be created and there is no album artwork', async () => {
            // Arrange
            const service: MetadataService = createService();
            const track: TrackModel = MockCreator.createTrackModelWithAlbumKey('path1', 'albumKey1');
            const fileMetaDataMock: any = {};
            fileMetadataFactoryMock.setup((x) => x.createAsync('path1')).returns(() => Promise.resolve(fileMetaDataMock));
            albumArtworkGetterMock.setup((x) => x.getAlbumArtworkAsync(fileMetaDataMock, false)).returns(() => Promise.resolve(undefined));
            cachedAlbumArtworkGetterMock.setup((x) => x.getCachedAlbumArtworkPath('albumKey1')).returns(() => '');

            // Act
            const imageUrl: string = await service.createAlbumImageUrlAsync(track, 0);

            // Assert
            expect(imageUrl).toEqual(Constants.emptyImage);
        });

        it('should create an empty image url if file metadata could be created and there is empty album artwork', async () => {
            // Arrange
            const service: MetadataService = createService();
            const track: TrackModel = MockCreator.createTrackModelWithAlbumKey('path1', 'albumKey1');
            const fileMetaDataMock: any = {};
            fileMetadataFactoryMock.setup((x) => x.createAsync('path1')).returns(() => Promise.resolve(fileMetaDataMock));
            const coverArt: Buffer = Buffer.from([]);
            albumArtworkGetterMock.setup((x) => x.getAlbumArtworkAsync(fileMetaDataMock, false)).returns(() => Promise.resolve(coverArt));
            imageProcessorMock.setup((x) => x.convertBufferToImageUrl(coverArt)).returns(() => 'bufferAsImageUrl');
            cachedAlbumArtworkGetterMock.setup((x) => x.getCachedAlbumArtworkPath('albumKey1')).returns(() => 'cachedAlbumArtworkPath1');

            // Act
            const imageUrl: string = await service.createAlbumImageUrlAsync(track, 0);

            // Assert
            expect(imageUrl).toEqual(Constants.emptyImage);
        });

        it('should return cover art if album artwork was found', async () => {
            // Arrange
            const service: MetadataService = createService();
            const track: TrackModel = MockCreator.createTrackModelWithAlbumKey('path1', 'albumKey1');
            const fileMetaDataMock: any = {};
            fileMetadataFactoryMock.setup((x) => x.createAsync('path1')).returns(() => Promise.resolve(fileMetaDataMock));
            const coverArt: Buffer = Buffer.from([1, 2, 3]);
            albumArtworkGetterMock.setup((x) => x.getAlbumArtworkAsync(fileMetaDataMock, false)).returns(() => Promise.resolve(coverArt));
            imageProcessorMock.setup((x) => x.convertBufferToImageUrl(coverArt)).returns(() => 'bufferAsImageUrl');
            imageProcessorMock.setup((x) => x.toJpegBufferAsync(coverArt, 80)).returns(() => Promise.resolve(coverArt));

            // Act
            const imageUrl: string = await service.createAlbumImageUrlAsync(track, 0);

            // Assert
            expect(imageUrl).toEqual('bufferAsImageUrl');
        });

        it('should not resize cover art if maximumSize of 0 is given', async () => {
            // Arrange
            const service: MetadataService = createService();
            const track: TrackModel = MockCreator.createTrackModelWithAlbumKey('path1', 'albumKey1');
            const fileMetaDataMock: any = {};
            fileMetadataFactoryMock.setup((x) => x.createAsync('path1')).returns(() => Promise.resolve(fileMetaDataMock));
            const coverArt: Buffer = Buffer.from([1, 2, 3]);
            albumArtworkGetterMock.setup((x) => x.getAlbumArtworkAsync(fileMetaDataMock, false)).returns(() => Promise.resolve(coverArt));
            imageProcessorMock.setup((x) => x.convertBufferToImageUrl(coverArt)).returns(() => 'bufferAsImageUrl');

            // Act
            const imageUrl: string = await service.createAlbumImageUrlAsync(track, 0);

            // Assert
            imageProcessorMock.verify((x) => x.toResizedJpegBufferAsync(It.isAny(), It.isAny(), It.isAny(), It.isAny()), Times.never());
        });

        it('should not resize cover art if maximumSize smaller than 0 is given', async () => {
            // Arrange
            const service: MetadataService = createService();
            const track: TrackModel = MockCreator.createTrackModelWithAlbumKey('path1', 'albumKey1');
            const fileMetaDataMock: any = {};
            fileMetadataFactoryMock.setup((x) => x.createAsync('path1')).returns(() => Promise.resolve(fileMetaDataMock));
            const coverArt: Buffer = Buffer.from([1, 2, 3]);
            albumArtworkGetterMock.setup((x) => x.getAlbumArtworkAsync(fileMetaDataMock, false)).returns(() => Promise.resolve(coverArt));
            imageProcessorMock.setup((x) => x.convertBufferToImageUrl(coverArt)).returns(() => 'bufferAsImageUrl');

            // Act
            const imageUrl: string = await service.createAlbumImageUrlAsync(track, -1);

            // Assert
            imageProcessorMock.verify((x) => x.toResizedJpegBufferAsync(It.isAny(), It.isAny(), It.isAny(), It.isAny()), Times.never());
        });

        it('should resize cover art if maximumSize larger than 0 is given', async () => {
            // Arrange
            const service: MetadataService = createService();
            const track: TrackModel = MockCreator.createTrackModelWithAlbumKey('path1', 'albumKey1');
            const fileMetaDataMock: any = {};
            fileMetadataFactoryMock.setup((x) => x.createAsync('path1')).returns(() => Promise.resolve(fileMetaDataMock));
            const coverArt: Buffer = Buffer.from([1, 2, 3]);
            albumArtworkGetterMock.setup((x) => x.getAlbumArtworkAsync(fileMetaDataMock, false)).returns(() => Promise.resolve(coverArt));
            imageProcessorMock.setup((x) => x.convertBufferToImageUrl(coverArt)).returns(() => 'bufferAsImageUrl');

            // Act
            const imageUrl: string = await service.createAlbumImageUrlAsync(track, 500);

            // Assert
            imageProcessorMock.verify((x) => x.toResizedJpegBufferAsync(coverArt, 500, 500, 80), Times.once());
        });
    });

    describe('saveTrackRatingAsync', () => {
        it('should update the track rating in the database', async () => {
            // Arrange
            settingsMock.setup((x) => x.saveRatingToAudioFiles).returns(() => false);
            const track: TrackModel = new TrackModel(new Track('path1.mp3'), dateTimeMock.object, translatorServiceMock.object, '');

            const service: MetadataService = createService();

            // Act
            await service.saveTrackRatingAsync(track);

            // Assert
            trackRepositoryMock.verify((x) => x.updateRating(track.id, track.rating), Times.once());
        });

        it('should not save the rating to the audio file if the setting saveRatingToAudioFiles is false', async () => {
            // Arrange
            settingsMock.setup((x) => x.saveRatingToAudioFiles).returns(() => false);
            const fileMetadataStub = new FileMetadataImplementation();
            fileMetadataFactoryMock.setup((x) => x.createAsync('path1.mp3')).returns(() => Promise.resolve(fileMetadataStub));
            const track: TrackModel = new TrackModel(new Track('path1.mp3'), dateTimeMock.object, translatorServiceMock.object, '');

            const service: MetadataService = createService();

            // Act
            await service.saveTrackRatingAsync(track);

            // Assert
            expect(fileMetadataStub.isSaved).toBeFalsy();
        });

        it('should not save the rating to the audio file if the setting saveRatingToAudioFiles is true but the file extension is not supported', async () => {
            // Arrange
            settingsMock.setup((x) => x.saveRatingToAudioFiles).returns(() => true);
            const fileMetadataStub = new FileMetadataImplementation();
            fileMetadataFactoryMock.setup((x) => x.createAsync('path2.wav')).returns(() => Promise.resolve(fileMetadataStub));
            const track: TrackModel = new TrackModel(new Track('path2.wav'), dateTimeMock.object, translatorServiceMock.object, '');

            const service: MetadataService = createService();

            // Act
            await service.saveTrackRatingAsync(track);

            // Assert
            expect(fileMetadataStub.isSaved).toBeFalsy();
        });

        it.each(['path1.mp3', 'path1.ogg', 'path1.opus', 'path1.flac', 'path1.OGG'])(
            'should save the rating to the audio file if the setting saveRatingToAudioFiles is true and the file is %s',
            async (path: string) => {
                // Arrange
                settingsMock.setup((x) => x.saveRatingToAudioFiles).returns(() => true);
                const fileMetadataStub = new FileMetadataImplementation();
                fileMetadataFactoryMock.setup((x) => x.createAsync(path)).returns(() => Promise.resolve(fileMetadataStub));
                const track: TrackModel = new TrackModel(new Track(path), dateTimeMock.object, translatorServiceMock.object, '');

                const service: MetadataService = createService();

                // Act
                await service.saveTrackRatingAsync(track);

                // Assert
                expect(fileMetadataStub.isSaved).toBeTruthy();
            },
        );

        it('should notify that rating is saved', async () => {
            // Arrange
            settingsMock.setup((x) => x.saveRatingToAudioFiles).returns(() => false);
            const track: TrackModel = new TrackModel(new Track('path1.mp3'), dateTimeMock.object, translatorServiceMock.object, '');

            const service: MetadataService = createService();

            const subscription: Subscription = new Subscription();
            let ratingSaved: boolean = false;

            subscription.add(
                service.ratingSaved$.subscribe(() => {
                    ratingSaved = true;
                }),
            );

            // Act
            await service.saveTrackRatingAsync(track);

            // Assert
            expect(ratingSaved).toBeTruthy();
        });

        it('should backup rating after saving', async () => {
            // Arrange
            settingsMock.setup((x) => x.saveRatingToAudioFiles).returns(() => false);
            const track: TrackModel = new TrackModel(new Track('path1.mp3'), dateTimeMock.object, translatorServiceMock.object, '');
            const service: MetadataService = createService();

            // Act
            await service.saveTrackRatingAsync(track);

            // Assert
            ratingBackupServiceMock.verify((x) => x.backupTrackRatingAsync(track), Times.once());
        });
    });

    describe('writeAllRatingsToFilesAsync', () => {
        it('should write only rated tracks in supported formats and count failures', async () => {
            // Arrange
            const tracks: Track[] = ['path1.mp3', 'path1.ogg', 'path1.opus', 'path1.flac', 'path2.wav'].map((path) => {
                const track: Track = new Track(path);
                track.rating = path === 'path1.opus' ? 0 : 6;
                return track;
            });
            trackRepositoryMock.setup((x) => x.getVisibleTracks()).returns(() => tracks);
            const fileMetadataStub = new FileMetadataImplementation();
            fileMetadataFactoryMock.setup((x) => x.createAsync('path1.mp3')).returns(() => Promise.resolve(fileMetadataStub));
            fileMetadataFactoryMock.setup((x) => x.createAsync('path1.ogg')).returns(() => Promise.reject(new Error('locked')));
            fileMetadataFactoryMock.setup((x) => x.createAsync('path1.flac')).returns(() => Promise.resolve(fileMetadataStub));

            // Act
            const result = await createService().writeAllRatingsToFilesAsync();

            // Assert
            expect(result).toEqual({ written: 2, failed: 1 });
            expect(fileMetadataStub.rating).toEqual(6);
        });
    });

    describe('saveTrackLove', () => {
        it('should update the track love in the database', () => {
            // Arrange
            settingsMock.setup((x) => x.saveRatingToAudioFiles).returns(() => false);
            const track: TrackModel = new TrackModel(new Track('path1.mp3'), dateTimeMock.object, translatorServiceMock.object, '');

            const service: MetadataService = createService();

            // Act
            service.saveTrackLove(track);

            // Assert
            trackRepositoryMock.verify((x) => x.updateLove(track.id, track.love), Times.once());
        });

        it('should notify that love is saved', () => {
            // Arrange
            settingsMock.setup((x) => x.saveRatingToAudioFiles).returns(() => false);
            const track: TrackModel = new TrackModel(new Track('path1.mp3'), dateTimeMock.object, translatorServiceMock.object, '');

            const service: MetadataService = createService();

            const subscription: Subscription = new Subscription();
            let loveSaved: boolean = false;

            subscription.add(
                service.loveSaved$.subscribe(() => {
                    loveSaved = true;
                }),
            );

            // Act
            service.saveTrackLove(track);

            // Assert
            expect(loveSaved).toBeTruthy();
        });

        it('should backup love after saving', () => {
            // Arrange
            settingsMock.setup((x) => x.saveRatingToAudioFiles).returns(() => false);
            const track: TrackModel = new TrackModel(new Track('path1.mp3'), dateTimeMock.object, translatorServiceMock.object, '');
            const service: MetadataService = createService();

            // Act
            service.saveTrackLove(track);

            // Assert
            ratingBackupServiceMock.verify((x) => x.backupTrackLoveAsync(track), Times.once());
        });
    });
});
