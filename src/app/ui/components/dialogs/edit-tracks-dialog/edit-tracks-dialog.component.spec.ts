import { IMock, It, Mock, Times } from 'typemoq';
import { TranslatorServiceBase } from '../../../../services/translator/translator.service.base';
import { EditTracksDialogComponent } from './edit-tracks-dialog.component';
import { TrackModel } from '../../../../services/track/track-model';
import { DialogServiceBase } from '../../../../services/dialog/dialog.service.base';
import { MetadataService } from '../../../../services/metadata/metadata.service';
import { FileMetadataFactoryBase } from '../../../../common/metadata/file-metadata.factory.base';
import { Logger } from '../../../../common/logger';
import { IndexingService } from '../../../../services/indexing/indexing.service';
import { OnlineAlbumArtworkGetter } from '../../../../services/indexing/online-album-artwork-getter';
import { DesktopBase } from '../../../../common/io/desktop.base';
import { ImageProcessor } from '../../../../common/image-processor';
import { MetadataPatcher } from '../../../../common/metadata/metadata-patcher';
import { TrackIdentifier } from '../../../../services/track-identification/track-identifier';
import { TrackIdentification } from '../../../../services/track-identification/track-identification';
import { IdentifiedRecording } from '../../../../services/track-identification/identified-recording';
import { ReleaseMatch } from '../../../../services/track-identification/release-match';
import type { ITagPatch } from 'musicbrainz-api/tags';
import { MusicFileMetadata } from '../../../../common/metadata/music-file-metadata';
import { ImageComparisonStatus } from '../../../../services/metadata/image-comparison-status';
import { ImageRenderData } from '../../../../services/metadata/image-render-data';
import { CommonModule } from '@angular/common';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import * as fs from 'node:fs';
import * as path from 'node:path';

describe('EditTracksDialogComponent', () => {
    let component: EditTracksDialogComponent;

    let dialogServiceMock: IMock<DialogServiceBase>;
    let translatorServiceMock: IMock<TranslatorServiceBase>;
    let metadataServiceMock: IMock<MetadataService>;
    let metadataPatcherMock: IMock<MetadataPatcher>;
    let indexingServiceMock: IMock<IndexingService>;
    let fileMetadataFactoryMock: IMock<FileMetadataFactoryBase>;
    let onlineAlbumArtworkGetterMock: IMock<OnlineAlbumArtworkGetter>;
    let loggerMock: IMock<Logger>;
    let desktopMock: IMock<DesktopBase>;
    let imageProcessorMock: IMock<ImageProcessor>;
    let trackIdentifierMock: IMock<TrackIdentifier>;
    let dataMock: TrackModel[];

    beforeEach(() => {
        dataMock = [];
        dialogServiceMock = Mock.ofType<DialogServiceBase>();
        translatorServiceMock = Mock.ofType<TranslatorServiceBase>();
        metadataServiceMock = Mock.ofType<MetadataService>();
        metadataPatcherMock = Mock.ofType<MetadataPatcher>();
        indexingServiceMock = Mock.ofType<IndexingService>();
        fileMetadataFactoryMock = Mock.ofType<FileMetadataFactoryBase>();
        onlineAlbumArtworkGetterMock = Mock.ofType<OnlineAlbumArtworkGetter>();
        loggerMock = Mock.ofType<Logger>();
        desktopMock = Mock.ofType<DesktopBase>();
        imageProcessorMock = Mock.ofType<ImageProcessor>();
        trackIdentifierMock = Mock.ofType<TrackIdentifier>();

        component = new EditTracksDialogComponent(
            dialogServiceMock.object,
            translatorServiceMock.object,
            metadataServiceMock.object,
            metadataPatcherMock.object,
            indexingServiceMock.object,
            fileMetadataFactoryMock.object,
            onlineAlbumArtworkGetterMock.object,
            loggerMock.object,
            desktopMock.object,
            imageProcessorMock.object,
            trackIdentifierMock.object,
            dataMock,
        );
    });

    describe('constructor', () => {
        it('should create', () => {
            // Arrange

            // Act

            // Assert
            expect(component).toBeDefined();
        });
    });

    describe('selection message', () => {
        beforeEach(() => {
            TestBed.configureTestingModule({
                declarations: [EditTracksDialogComponent],
                imports: [CommonModule, FormsModule, TranslateModule.forRoot()],
                providers: [
                    { provide: DialogServiceBase, useValue: dialogServiceMock.object },
                    { provide: TranslatorServiceBase, useValue: translatorServiceMock.object },
                    { provide: MetadataService, useValue: metadataServiceMock.object },
                    { provide: MetadataPatcher, useValue: metadataPatcherMock.object },
                    { provide: IndexingService, useValue: indexingServiceMock.object },
                    { provide: FileMetadataFactoryBase, useValue: fileMetadataFactoryMock.object },
                    { provide: OnlineAlbumArtworkGetter, useValue: onlineAlbumArtworkGetterMock.object },
                    { provide: Logger, useValue: loggerMock.object },
                    { provide: DesktopBase, useValue: desktopMock.object },
                    { provide: ImageProcessor, useValue: imageProcessorMock.object },
                    { provide: TrackIdentifier, useValue: trackIdentifierMock.object },
                    { provide: MAT_DIALOG_DATA, useValue: dataMock },
                ],
                schemas: [NO_ERRORS_SCHEMA],
            });
            const translations = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../../../assets/i18n/en.json'), 'utf-8'));
            const translate = TestBed.inject(TranslateService);
            translate.setTranslation('en', translations);
            translate.use('en');
            translatorServiceMock.setup((x) => x.getAsync(It.isAny())).returns(() => Promise.resolve('Multiple values'));
            metadataServiceMock.setup((x) => x.compareImages(It.isAny())).returns(() => ImageComparisonStatus.None);
            metadataServiceMock.setup((x) => x.createTrackImageUrlAsync(It.isAny())).returns(() => Promise.resolve(''));
            metadataPatcherMock
                .setup((x) => x.joinUnsplittableMetadata(It.isAny()))
                .returns((values) => new MetadataPatcher().joinUnsplittableMetadata(values));
        });

        it.each([1, 2, 42])('shows the selected count only for multiple songs (%i selected)', async (count) => {
            for (let i = 0; i < count; i++) {
                const track = Mock.ofType<TrackModel>();
                const trackPath = `track-${i}`;
                track.setup((x) => x.path).returns(() => trackPath);
                dataMock.push(track.object);
                fileMetadataFactoryMock
                    .setup((x) => x.createAsync(trackPath))
                    .returns(() => Promise.resolve(new MusicFileMetadata(trackPath)));
            }
            const fixture = TestBed.createComponent(EditTracksDialogComponent);

            fixture.detectChanges();
            await fixture.whenStable();
            fixture.detectChanges();

            const message = fixture.nativeElement.querySelector('.edit-tracks__selection-message');
            if (count > 1) {
                expect(message.textContent.trim()).toBe(`You selected ${count} songs. The changes will affect all selected songs.`);
            } else {
                expect(message).toBeNull();
            }
        });

        it('counts selected songs even when reading a song fails', async () => {
            for (const trackPath of ['first', 'second']) {
                const track = Mock.ofType<TrackModel>();
                track.setup((x) => x.path).returns(() => trackPath);
                dataMock.push(track.object);
            }
            fileMetadataFactoryMock.setup((x) => x.createAsync('first')).returns(() => Promise.reject(new Error('Read failed')));
            fileMetadataFactoryMock.setup((x) => x.createAsync('second')).returns(() => Promise.resolve(new MusicFileMetadata('second')));
            const fixture = TestBed.createComponent(EditTracksDialogComponent);

            fixture.detectChanges();
            await fixture.whenStable();
            fixture.detectChanges();

            expect(fixture.nativeElement.querySelector('.edit-tracks__selection-message').textContent.trim()).toBe(
                'You selected 2 songs. The changes will affect all selected songs.',
            );
        });
    });

    describe('editing metadata', () => {
        const multipleValues = 'Multiple values';
        const arrayFields = ['artists', 'albumArtists', 'genres', 'composers'] as const;
        const numberFields = ['year', 'trackNumber', 'trackCount', 'discNumber', 'discCount', 'beatsPerMinute'] as const;

        async function initialize(metadata: MusicFileMetadata[]): Promise<void> {
            for (const item of metadata) {
                const track = Mock.ofType<TrackModel>();
                track.setup((x) => x.path).returns(() => item.path);
                dataMock.push(track.object);
                fileMetadataFactoryMock.setup((x) => x.createAsync(item.path)).returns(() => Promise.resolve(item));
                jest.spyOn(item, 'save').mockResolvedValue(undefined);
            }

            translatorServiceMock.setup((x) => x.getAsync(It.isAny())).returns(() => Promise.resolve(multipleValues));
            metadataServiceMock.setup((x) => x.compareImages(It.isAny())).returns(() => ImageComparisonStatus.None);
            metadataServiceMock.setup((x) => x.createTrackImageUrlAsync(It.isAny())).returns(() => Promise.resolve(''));
            metadataPatcherMock
                .setup((x) => x.joinUnsplittableMetadata(It.isAny()))
                .returns((values) => new MetadataPatcher().joinUnsplittableMetadata(values));
            indexingServiceMock.setup((x) => x.indexAfterTagChangeAsync(It.isAny())).returns(() => Promise.resolve());

            await component.ngOnInit();
        }

        it('displays equal array values for independently loaded tracks', async () => {
            const first = new MusicFileMetadata('first');
            const second = new MusicFileMetadata('second');
            for (const field of arrayFields) {
                first[field] = ['One', 'Two'];
                second[field] = ['One', 'Two'];
            }

            await initialize([first, second]);

            for (const field of arrayFields) {
                expect(component[field]).toBe('One;Two');
            }
        });

        it('displays blank for empty arrays and applies the same metadata patching as single-track editing', async () => {
            const first = new MusicFileMetadata('first');
            const second = new MusicFileMetadata('second');
            first.artists = ['AC', 'DC'];
            second.artists = ['AC', 'DC'];

            await initialize([first, second]);

            expect(component.artists).toBe('AC/DC');
            expect(component.albumArtists).toBe('');
            expect(component.genres).toBe('');
            expect(component.composers).toBe('');
        });

        it.each(arrayFields)('preserves differing %s values when saving', async (field) => {
            const first = new MusicFileMetadata('first');
            const second = new MusicFileMetadata('second');
            first[field] = ['One', 'Two'];
            second[field] = ['One', 'Other'];

            await initialize([first, second]);
            expect(component[field]).toBe(multipleValues);
            await component.saveMetadataAsync();

            expect(first[field]).toEqual(['One', 'Two']);
            expect(second[field]).toEqual(['One', 'Other']);
            expect(first.save).toHaveBeenCalledTimes(1);
            expect(second.save).toHaveBeenCalledTimes(1);
        });

        it.each(arrayFields)('detects different lengths in %s', async (field) => {
            const first = new MusicFileMetadata('first');
            const second = new MusicFileMetadata('second');
            first[field] = ['One', 'Two'];
            second[field] = ['One'];
            await initialize([first, second]);
            expect(component[field]).toBe(multipleValues);
        });

        it('displays blank numeric fields as blank for multiple tracks', async () => {
            const first = new MusicFileMetadata('first');
            const second = new MusicFileMetadata('second');
            await initialize([first, second]);

            for (const field of numberFields) {
                expect(component[field]).toBe('');
            }
            await component.saveMetadataAsync();
            for (const field of numberFields) {
                expect(first[field]).toBe(0);
                expect(second[field]).toBe(0);
            }
        });

        it('preserves single-track formatting', async () => {
            const metadata = new MusicFileMetadata('first');
            metadata.artists = ['AC', 'DC'];
            metadata.trackCount = 12;

            await initialize([metadata]);

            expect(component.artists).toBe('AC/DC');
            expect(component.trackCount).toBe('12');
            expect(component.beatsPerMinute).toBe('');
        });

        it.each(arrayFields)('detects different ordering in %s', async (field) => {
            const first = new MusicFileMetadata('first');
            const second = new MusicFileMetadata('second');
            first[field] = ['One', 'Two'];
            second[field] = ['Two', 'One'];
            await initialize([first, second]);
            expect(component[field]).toBe(multipleValues);
        });

        it.each(numberFields)('displays shared %s values correctly', async (field) => {
            const first = new MusicFileMetadata('first');
            const second = new MusicFileMetadata('second');
            first[field] = 123;
            second[field] = 123;
            await initialize([first, second]);
            expect(component[field]).toBe('123');
        });

        it.each(numberFields)('preserves differing %s values when saving', async (field) => {
            const first = new MusicFileMetadata('first');
            const second = new MusicFileMetadata('second');
            first[field] = 0;
            second[field] = 123;
            await initialize([first, second]);
            expect(component[field]).toBe(multipleValues);
            await component.saveMetadataAsync();
            expect(first[field]).toBe(0);
            expect(second[field]).toBe(123);
        });

        it('preserves differing track counts when disc counts match', async () => {
            const first = new MusicFileMetadata('first');
            const second = new MusicFileMetadata('second');
            first.trackCount = 12;
            second.trackCount = 13;
            first.discCount = second.discCount = 1;
            await initialize([first, second]);

            expect(component.trackCount).toBe(multipleValues);
            expect(component.discCount).toBe('1');
            await component.saveMetadataAsync();
            expect(first.trackCount).toBe(12);
            expect(second.trackCount).toBe(13);
        });

        it('displays shared track counts independently of differing disc counts', async () => {
            const first = new MusicFileMetadata('first');
            const second = new MusicFileMetadata('second');
            first.trackCount = second.trackCount = 12;
            first.discCount = 1;
            second.discCount = 2;
            await initialize([first, second]);

            expect(component.trackCount).toBe('12');
            expect(component.discCount).toBe(multipleValues);
            await component.saveMetadataAsync();
            expect(first.trackCount).toBe(12);
            expect(second.trackCount).toBe(12);
            expect(first.discCount).toBe(1);
            expect(second.discCount).toBe(2);
        });

        it('saves edited array fields and displays the shared values when reopened', async () => {
            const first = new MusicFileMetadata('first');
            const second = new MusicFileMetadata('second');
            for (const field of arrayFields) {
                first[field] = ['First'];
                second[field] = ['Second'];
            }
            await initialize([first, second]);
            for (const field of arrayFields) {
                component[field] = 'Shared;Other';
            }
            await component.saveMetadataAsync();

            component = new EditTracksDialogComponent(
                dialogServiceMock.object,
                translatorServiceMock.object,
                metadataServiceMock.object,
                metadataPatcherMock.object,
                indexingServiceMock.object,
                fileMetadataFactoryMock.object,
                onlineAlbumArtworkGetterMock.object,
                loggerMock.object,
                desktopMock.object,
                imageProcessorMock.object,
                trackIdentifierMock.object,
                dataMock,
            );
            await component.ngOnInit();
            for (const field of arrayFields) {
                expect(first[field]).toEqual(['Shared', 'Other']);
                expect(second[field]).toEqual(['Shared', 'Other']);
                expect(component[field]).toBe('Shared;Other');
            }
        });
    });

    describe('identifying', () => {
        // As musicbrainz-api's toTagPatch() gives them.
        const recordingTags: ITagPatch = {
            title: 'Grateful Song',
            artist: 'Villagers',
            artists: ['Villagers'],
            mbArtistId: ['villagers-id'],
            mbRecordingId: 'recording-1',
            mbWorkId: 'work-1',
            isrcs: ['GBCEL1200431'],
            acoustId: 'acoustid-1',
            genres: ['indie rock', 'folk rock'],
            composers: ["Conor J. O'Brien"],
            producers: ['Tommy McLaughlin'],
        };
        const recording = new IdentifiedRecording('recording-1', 'acoustid-1', 0.97, {
            ...recordingTags,
            mbReleaseId: null,
            mbReleaseGroupId: null,
            mbReleaseTrackId: null,
            mbAlbumArtistId: null,
        });
        const cd: ReleaseMatch = {
            releaseId: 'release-cd-gb',
            tags: {
                ...recordingTags,
                album: '{Awayland}',
                albumArtist: 'Villagers',
                albumArtists: ['Villagers'],
                mbAlbumArtistId: ['villagers-id'],
                mbReleaseId: 'release-cd-gb',
                mbReleaseGroupId: 'release-group-1',
                mbReleaseTrackId: 'release-track-1',
                date: '2013-01-14',
                originalDate: null,
                originalYear: null,
                track: { no: 9, of: 11 },
                disk: { no: 1 },
                releaseType: ['album', 'compilation'],
                releaseStatus: 'official',
                releaseCountry: 'GB',
                media: 'CD',
                barcode: null,
            },
        };
        const agreed: ITagPatch = { mbReleaseGroupId: 'release-group-1', album: '{Awayland}', date: '2013', track: { no: 9 } };

        async function initialize(
            paths: string[],
            configure: (metadata: MusicFileMetadata) => void = () => {},
        ): Promise<MusicFileMetadata[]> {
            const metadata: MusicFileMetadata[] = [];
            for (const trackPath of paths) {
                const item = new MusicFileMetadata(trackPath);
                item.title = 'Old title';
                item.album = 'Old album';
                item.year = 1999;
                item.discCount = 2;
                item.genres = ['Old genre'];
                item.conductor = 'Old conductor';
                configure(item);
                jest.spyOn(item, 'save').mockResolvedValue(undefined);
                metadata.push(item);
                const track = Mock.ofType<TrackModel>();
                track.setup((x) => x.path).returns(() => trackPath);
                dataMock.push(track.object);
                fileMetadataFactoryMock.setup((x) => x.createAsync(trackPath)).returns(() => Promise.resolve(item));
            }
            translatorServiceMock.setup((x) => x.getAsync(It.isAny())).returns((key: string) => Promise.resolve(key));
            metadataServiceMock.setup((x) => x.compareImages(It.isAny())).returns(() => ImageComparisonStatus.None);
            metadataServiceMock.setup((x) => x.createTrackImageUrlAsync(It.isAny())).returns(() => Promise.resolve(''));
            metadataPatcherMock
                .setup((x) => x.joinUnsplittableMetadata(It.isAny()))
                .returns((values) => new MetadataPatcher().joinUnsplittableMetadata(values));
            indexingServiceMock.setup((x) => x.indexAfterTagChangeAsync(It.isAny())).returns(() => Promise.resolve());

            await component.ngOnInit();

            return metadata;
        }

        function givenIdentification(identification: TrackIdentification | undefined): void {
            trackIdentifierMock
                .setup((x) => x.identifyAsync('/music/track.mp3', It.isAnyString()))
                .returns(() => Promise.resolve(identification));
        }

        it('can identify a single track, but not several', async () => {
            await initialize(['first']);
            expect(component.canIdentify).toBe(true);

            dataMock.length = 0;
            component = new EditTracksDialogComponent(
                dialogServiceMock.object,
                translatorServiceMock.object,
                metadataServiceMock.object,
                metadataPatcherMock.object,
                indexingServiceMock.object,
                fileMetadataFactoryMock.object,
                onlineAlbumArtworkGetterMock.object,
                loggerMock.object,
                desktopMock.object,
                imageProcessorMock.object,
                trackIdentifierMock.object,
                dataMock,
            );
            await initialize(['first', 'second']);
            expect(component.canIdentify).toBe(false);
        });

        it('identifies by the track’s album as shown', async () => {
            await initialize(['/music/track.mp3']);
            component.albumTitle = 'Typed album';
            trackIdentifierMock.setup((x) => x.identifyAsync('/music/track.mp3', 'Typed album')).returns(() => Promise.resolve(undefined));

            await component.identifyAsync();

            trackIdentifierMock.verify((x) => x.identifyAsync('/music/track.mp3', 'Typed album'), Times.once());
        });

        it('fills in the recording and the agreed release fields without asking, keeping what they do not know', async () => {
            const [metadata] = await initialize(['/music/track.mp3']);
            givenIdentification(new TrackIdentification(recording, [cd], agreed));

            await component.identifyAsync();

            expect(component.title).toBe('Grateful Song');
            expect(component.artists).toBe('Villagers');
            expect(component.genres).toBe('indie rock;folk rock');
            expect(component.composers).toBe("Conor J. O'Brien");
            expect(component.conductor).toBe('Old conductor');
            expect(component.albumTitle).toBe('{Awayland}');
            expect(component.year).toBe('2013');
            expect(component.trackNumber).toBe('9');
            expect(component.trackCount).toBe('');
            expect(component.discCount).toBe('2');
            expect(component.canChooseRelease).toBe(true);
            dialogServiceMock.verify((x) => x.showChooseReleaseDialogAsync(It.isAny()), Times.never());
            expect(metadata.save).not.toHaveBeenCalled();
        });

        it('writes the recording’s identifiers and credits, and the agreed release’s, on save', async () => {
            const [metadata] = await initialize(['/music/track.mp3'], (item) => {
                item.extendedTags = { lyricists: ['Kept lyricist'], mbReleaseId: 'old-release', barcode: 'old-barcode' };
            });
            givenIdentification(new TrackIdentification(recording, [cd], agreed));

            await component.identifyAsync();
            await component.saveMetadataAsync();

            expect(metadata.extendedTags).toEqual({
                mbRecordingId: 'recording-1',
                acoustId: 'acoustid-1',
                mbArtistId: ['villagers-id'],
                isrcs: ['GBCEL1200431'],
                mbWorkId: 'work-1',
                lyricists: ['Kept lyricist'],
                producers: ['Tommy McLaughlin'],
                mbReleaseGroupId: 'release-group-1',
                // Another recording than tagged: release tags the releases do not agree on are cleared.
                mbReleaseId: null,
                mbReleaseTrackId: null,
                mbAlbumArtistId: null,
                releaseCountry: null,
                media: null,
                barcode: null,
                releaseStatus: null,
                releaseType: null,
            });
            expect(metadata.save).toHaveBeenCalled();
        });

        it('keeps the release tags of a track already tagged with this recording', async () => {
            const [metadata] = await initialize(['/music/track.mp3'], (item) => {
                item.extendedTags = { mbRecordingId: 'recording-1', mbReleaseId: 'tagged-release', barcode: 'tagged-barcode' };
            });
            givenIdentification(new TrackIdentification(recording, [cd], agreed));

            await component.identifyAsync();
            await component.saveMetadataAsync();

            expect(metadata.extendedTags.mbReleaseId).toBe('tagged-release');
            expect(metadata.extendedTags.barcode).toBe('tagged-barcode');
            expect(metadata.extendedTags.mbReleaseGroupId).toBe('release-group-1');
        });

        it('fills in the chosen release, replacing the release tags', async () => {
            const [metadata] = await initialize(['/music/track.mp3'], (item) => {
                item.extendedTags = { mbRecordingId: 'recording-1', barcode: 'other-edition' };
            });
            givenIdentification(new TrackIdentification(recording, [cd], {}));
            dialogServiceMock.setup((x) => x.showChooseReleaseDialogAsync([cd])).returns(() => Promise.resolve(cd));

            await component.identifyAsync();
            expect(component.albumTitle).toBe('Old album');
            await component.chooseReleaseAsync();
            await component.saveMetadataAsync();

            expect(component.albumTitle).toBe('{Awayland}');
            expect(component.albumArtists).toBe('Villagers');
            expect(component.trackCount).toBe('11');
            expect(component.discNumber).toBe('1');
            expect(metadata.extendedTags).toEqual(
                expect.objectContaining({
                    mbReleaseId: 'release-cd-gb',
                    mbReleaseTrackId: 'release-track-1',
                    mbAlbumArtistId: ['villagers-id'],
                    releaseCountry: 'GB',
                    media: 'CD',
                    barcode: null,
                    releaseStatus: 'official',
                    releaseType: ['album', 'compilation'],
                }),
            );
        });

        it('changes nothing when no release is chosen', async () => {
            await initialize(['/music/track.mp3']);
            givenIdentification(new TrackIdentification(recording, [cd], {}));
            dialogServiceMock.setup((x) => x.showChooseReleaseDialogAsync(It.isAny())).returns(() => Promise.resolve(undefined));

            await component.identifyAsync();
            await component.chooseReleaseAsync();

            expect(component.albumTitle).toBe('Old album');
        });

        it('offers no release to choose for a recording on no release', async () => {
            await initialize(['/music/track.mp3']);
            givenIdentification(new TrackIdentification(recording, [], {}));

            await component.identifyAsync();

            expect(component.title).toBe('Grateful Song');
            expect(component.canChooseRelease).toBe(false);
        });

        it('tells the user when the track could not be identified', async () => {
            await initialize(['/music/track.mp3']);
            givenIdentification(undefined);

            await component.identifyAsync();

            dialogServiceMock.verify((x) => x.showInfoDialog('no-track-matches-found'), Times.once());
            expect(component.title).toBe('Old title');
            expect(component.canChooseRelease).toBe(false);
        });

        it('logs and shows an error when identifying fails', async () => {
            await initialize(['/music/track.mp3']);
            trackIdentifierMock
                .setup((x) => x.identifyAsync(It.isAny(), It.isAny()))
                .returns(() => Promise.reject(new Error('invalid API key')));

            await component.identifyAsync();

            loggerMock.verify(
                (x) => x.error(It.isAny(), 'Failed to identify track', 'EditTracksDialogComponent', 'identifyAsync'),
                Times.once(),
            );
            dialogServiceMock.verify((x) => x.showErrorDialog('identify-track-error'), Times.once());
            expect(component.isIdentifying).toBe(false);
            expect(component.title).toBe('Old title');
        });

        describe('the release group cover', () => {
            const cover = Buffer.from('cover');

            function givenCover(releaseGroupId: string, result: Promise<Buffer | undefined>): void {
                trackIdentifierMock.setup((x) => x.getReleaseGroupCoverAsync(releaseGroupId)).returns(() => result);
                metadataServiceMock
                    .setup((x) => x.getImageRenderDataAsync(cover))
                    .returns(() => Promise.resolve(new ImageRenderData('data:cover', cover)));
            }

            it('is added on identifying a track without a cover, and saved on OK', async () => {
                const [metadata] = await initialize(['/music/track.mp3']);
                givenIdentification(new TrackIdentification(recording, [cd], agreed));
                givenCover('release-group-1', Promise.resolve(cover));

                await component.identifyAsync();
                expect(component.imagePath).toBe('data:cover');
                await component.saveMetadataAsync();

                expect(metadata.picture).toBe(cover);
            });

            it('does not replace the cover of a track on identifying', async () => {
                await initialize(['/music/track.mp3'], (item) => {
                    item.picture = Buffer.from('existing');
                });
                givenIdentification(new TrackIdentification(recording, [cd], agreed));
                givenCover('release-group-1', Promise.resolve(cover));

                await component.identifyAsync();

                trackIdentifierMock.verify((x) => x.getReleaseGroupCoverAsync(It.isAny()), Times.never());
            });

            it('is not looked for when the releases do not agree on the release group', async () => {
                await initialize(['/music/track.mp3']);
                givenIdentification(new TrackIdentification(recording, [cd], {}));

                await component.identifyAsync();

                trackIdentifierMock.verify((x) => x.getReleaseGroupCoverAsync(It.isAny()), Times.never());
            });

            it('replaces the cover of a track on choosing a release', async () => {
                const [metadata] = await initialize(['/music/track.mp3'], (item) => {
                    item.picture = Buffer.from('existing');
                });
                givenIdentification(new TrackIdentification(recording, [cd], {}));
                dialogServiceMock.setup((x) => x.showChooseReleaseDialogAsync([cd])).returns(() => Promise.resolve(cd));
                givenCover('release-group-1', Promise.resolve(cover));

                await component.identifyAsync();
                await component.chooseReleaseAsync();
                await component.saveMetadataAsync();

                expect(metadata.picture).toBe(cover);
                expect(component.isIdentifying).toBe(false);
            });

            it('is logged, not shown as an error, when it cannot be downloaded', async () => {
                await initialize(['/music/track.mp3']);
                givenIdentification(new TrackIdentification(recording, [cd], agreed));
                givenCover('release-group-1', Promise.reject(new Error('503')));

                await component.identifyAsync();

                expect(component.title).toBe('Grateful Song');
                loggerMock.verify(
                    (x) => x.error(It.isAny(), It.isAnyString(), 'EditTracksDialogComponent', 'showReleaseGroupCoverAsync'),
                    Times.once(),
                );
                dialogServiceMock.verify((x) => x.showErrorDialog(It.isAny()), Times.never());
                expect(component.isIdentifying).toBe(false);
            });
        });

        it('leaves the hidden tags of several edited tracks alone', async () => {
            const metadata = await initialize(['first', 'second'], (item) => {
                item.extendedTags = { isrcs: [item.path] };
            });

            await component.saveMetadataAsync();

            expect(metadata.map((item) => item.extendedTags)).toEqual([{ isrcs: ['first'] }, { isrcs: ['second'] }]);
        });
    });
});
