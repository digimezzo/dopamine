import { IMock, It, Mock, Times } from 'typemoq';
import type { IRecording, IRelation, IRelease } from 'musicbrainz-api';
import { TrackIdentifier } from './track-identifier';
import { TrackIdentification } from './track-identification';
import { ReleaseMatch } from './release-match';
import { AudioFingerprinter } from '../../common/audio/audio-fingerprinter';
import { AudioFingerprint } from '../../common/audio/audio-fingerprint';
import { AcoustIdApi } from '../../common/api/acoustid/acoustid.api';
import { AcoustIdRecording, AcoustIdResult } from '../../common/api/acoustid/acoustid-result';
import * as tagMapping from 'musicbrainz-api/tags';
import { MusicBrainzApi } from '../../common/api/musicbrainz/musicbrainz.api';
import { Logger } from '../../common/logger';
import { ImageProcessor } from '../../common/image-processor';

const villagers = { name: 'Villagers', joinphrase: '', artist: { id: 'villagers-id', name: 'Villagers' } as never };

function createRelease(overrides: Partial<IRelease> = {}, medium: Record<string, unknown> = {}): IRelease {
    return {
        id: 'release-cd-gb',
        title: '{Awayland}',
        date: '2013-01-14',
        country: 'GB',
        status: 'Official',
        barcode: '5414939352451',
        'artist-credit': [villagers],
        'release-group': { id: 'release-group-1', 'primary-type': 'Album', 'secondary-types': [] } as never,
        media: [
            {
                position: 1,
                format: 'CD',
                'track-count': 11,
                tracks: [{ id: 'release-track-1', position: 9, number: '9', title: 'Grateful Song', length: 0 }],
                ...medium,
            },
        ],
        ...overrides,
    } as IRelease;
}

function artistRelation(type: string, name: string, credit: string = ''): IRelation {
    return { type: type, 'target-type': 'artist', 'target-credit': credit, artist: { name: name } } as unknown as IRelation;
}

function createRecording(overrides: Partial<IRecording> = {}): IRecording {
    return {
        id: 'recording-1',
        title: 'Grateful Song',
        'artist-credit': [villagers],
        isrcs: ['GBCEL1200431'],
        genres: [
            { id: 'g1', name: 'rock', count: 1 },
            { id: 'g2', name: 'indie rock', count: 4 },
            { id: 'g3', name: 'folk rock', count: 2 },
            { id: 'g4', name: 'chamber pop', count: 1 },
        ],
        relations: [
            artistRelation('producer', 'Tommy McLaughlin'),
            artistRelation('producer', "Conor J. O'Brien"),
            artistRelation('mix', 'Tommy McLaughlin'),
            artistRelation('engineer', 'Tommy McLaughlin'),
            artistRelation('mastering', 'Tommy McLaughlin'),
            artistRelation('conductor', 'Someone', 'Credited Conductor'),
            {
                type: 'performance',
                'target-type': 'work',
                work: {
                    id: 'work-1',
                    title: 'Grateful Song',
                    relations: [artistRelation('writer', "Conor J. O'Brien"), artistRelation('composer', 'A Composer')],
                },
            } as unknown as IRelation,
        ],
        releases: [createRelease()],
        ...overrides,
    } as IRecording;
}

describe('TrackIdentifier', () => {
    let audioFingerprinterMock: IMock<AudioFingerprinter>;
    let acoustIdApiMock: IMock<AcoustIdApi>;
    let musicBrainzApiMock: IMock<MusicBrainzApi>;
    let loggerMock: IMock<Logger>;
    let imageProcessorMock: IMock<ImageProcessor>;
    let identifier: TrackIdentifier;
    let lookedUp: string[];

    function givenAcoustIdResults(...results: AcoustIdResult[]): void {
        acoustIdApiMock.setup((x) => x.lookupAsync('fingerprint', 215.6)).returns(() => Promise.resolve(results));
    }

    function givenRecordings(...recordings: IRecording[]): void {
        musicBrainzApiMock
            .setup((x) => x.getRecordingAsync(It.isAnyString()))
            .returns((id: string) => {
                lookedUp.push(id);
                const recording = recordings.find((r) => r.id === id);
                return recording ? Promise.resolve(recording) : Promise.reject(new Error(`503 for ${id}`));
            });
    }

    async function identifyAsync(album: string = '{Awayland}'): Promise<TrackIdentification> {
        const identification = await identifier.identifyAsync('/music/track.mp3', album);
        expect(identification).toBeDefined();
        return identification!;
    }

    beforeEach(() => {
        audioFingerprinterMock = Mock.ofType<AudioFingerprinter>();
        acoustIdApiMock = Mock.ofType<AcoustIdApi>();
        musicBrainzApiMock = Mock.ofType<MusicBrainzApi>();
        loggerMock = Mock.ofType<Logger>();
        imageProcessorMock = Mock.ofType<ImageProcessor>();
        lookedUp = [];
        // The real mapping, as the identification is musicbrainz-api's tag patch.
        musicBrainzApiMock.setup((x) => x.getTagMappingAsync()).returns(() => Promise.resolve(tagMapping));

        audioFingerprinterMock
            .setup((x) => x.calculateFingerprintAsync('/music/track.mp3'))
            .returns(() => Promise.resolve(new AudioFingerprint('fingerprint', 215.6)));

        identifier = new TrackIdentifier(
            audioFingerprinterMock.object,
            acoustIdApiMock.object,
            musicBrainzApiMock.object,
            imageProcessorMock.object,
            loggerMock.object,
        );
    });

    describe('the recording', () => {
        it('should give the release-neutral metadata of the recording', async () => {
            givenAcoustIdResults(new AcoustIdResult('acoustid-1', 0.97, [new AcoustIdRecording('recording-1', 102)]));
            givenRecordings(createRecording());

            const { recording } = await identifyAsync();

            expect(recording.recordingId).toEqual('recording-1');
            expect(recording.acoustId).toEqual('acoustid-1');
            expect(recording.score).toEqual(0.97);
            expect(recording.tags).toMatchObject({
                title: 'Grateful Song',
                artist: 'Villagers',
                artists: ['Villagers'],
                mbArtistId: ['villagers-id'],
                genres: ['indie rock', 'folk rock', 'rock'],
                isrcs: ['GBCEL1200431'],
                mbRecordingId: 'recording-1',
                mbWorkId: 'work-1',
                acoustId: 'acoustid-1',
            });
        });

        it('should clear the release identifiers, as the recording is on no release in particular', async () => {
            givenAcoustIdResults(new AcoustIdResult('acoustid-1', 0.97, [new AcoustIdRecording('recording-1', 102)]));
            givenRecordings(createRecording());

            const { recording } = await identifyAsync();

            expect(recording.tags).toMatchObject({
                mbReleaseId: null,
                mbReleaseGroupId: null,
                mbReleaseTrackId: null,
                mbAlbumArtistId: null,
            });
            expect(recording.tags).not.toHaveProperty('album');
        });

        it('should credit the recording artists and, from the work, its composers, lyricists and writers', async () => {
            givenAcoustIdResults(new AcoustIdResult('acoustid-1', 0.97, [new AcoustIdRecording('recording-1', 102)]));
            givenRecordings(createRecording());

            const { recording } = await identifyAsync();

            const { composers, lyricists, writers, conductors, arrangers, producers, engineers, mixers, remixers } = recording.tags;
            // Credits MusicBrainz lacks are left out, as they may have been entered by hand.
            expect({ composers, lyricists, writers, conductors, arrangers, producers, engineers, mixers, remixers }).toEqual({
                composers: ['A Composer'],
                lyricists: undefined,
                writers: ["Conor J. O'Brien"],
                conductors: ['Credited Conductor'],
                arrangers: undefined,
                producers: ['Tommy McLaughlin', "Conor J. O'Brien"],
                engineers: ['Tommy McLaughlin'],
                mixers: ['Tommy McLaughlin'],
                remixers: undefined,
            });
        });

        it('should take the best scoring recording, then the one most submissions link to', async () => {
            givenAcoustIdResults(
                new AcoustIdResult('acoustid-low', 0.8, [new AcoustIdRecording('recording-low', 500)]),
                new AcoustIdResult('acoustid-high', 0.97, [
                    new AcoustIdRecording('recording-few', 3),
                    new AcoustIdRecording('recording-many', 102),
                ]),
            );
            givenRecordings(createRecording({ id: 'recording-few' }), createRecording({ id: 'recording-many' }));

            const { recording } = await identifyAsync();

            expect(recording.recordingId).toEqual('recording-many');
            expect(lookedUp).toEqual(['recording-many']);
        });

        it('should prefer a next recording that is on the track’s album, looking at no more than three', async () => {
            givenAcoustIdResults(
                new AcoustIdResult('acoustid-1', 0.97, [
                    new AcoustIdRecording('single-version', 50),
                    new AcoustIdRecording('other-single', 40),
                    new AcoustIdRecording('album-version', 30),
                    new AcoustIdRecording('too-far', 20),
                ]),
            );
            givenRecordings(
                createRecording({ id: 'single-version', releases: [createRelease({ title: 'Grateful Song (single)' })] }),
                createRecording({ id: 'other-single', releases: [createRelease({ title: 'Another single' })] }),
                createRecording({ id: 'album-version' }),
            );

            const { recording } = await identifyAsync('{AWAYLAND} ');

            expect(recording.recordingId).toEqual('album-version');
            expect(lookedUp).toEqual(['single-version', 'other-single', 'album-version']);
        });

        it('should keep the best recording when none is on the track’s album', async () => {
            givenAcoustIdResults(
                new AcoustIdResult('acoustid-1', 0.97, [new AcoustIdRecording('best', 50), new AcoustIdRecording('second', 40)]),
            );
            givenRecordings(createRecording({ id: 'best' }), createRecording({ id: 'second' }));

            const { recording } = await identifyAsync('Some other album');

            expect(recording.recordingId).toEqual('best');
            expect(lookedUp).toEqual(['best', 'second']);
        });

        it('should skip a recording that cannot be looked up', async () => {
            givenAcoustIdResults(
                new AcoustIdResult('acoustid-1', 0.97, [new AcoustIdRecording('missing', 50), new AcoustIdRecording('recording-1', 40)]),
            );
            givenRecordings(createRecording());

            const { recording } = await identifyAsync();

            expect(recording.recordingId).toEqual('recording-1');
            loggerMock.verify((x) => x.error(It.isAny(), It.isAnyString(), 'TrackIdentifier', 'identifyAsync'), Times.once());
        });

        it('should reject when no recording can be looked up', async () => {
            givenAcoustIdResults(new AcoustIdResult('acoustid-1', 0.97, [new AcoustIdRecording('missing', 50)]));
            givenRecordings();

            await expect(identifier.identifyAsync('/music/track.mp3', '')).rejects.toThrow('503 for missing');
        });

        it('should identify nothing when AcoustID knows no recording scoring well enough', async () => {
            givenAcoustIdResults(
                new AcoustIdResult('acoustid-1', 0.49, [new AcoustIdRecording('recording-1', 50)]),
                new AcoustIdResult('acoustid-2', 0.9, []),
            );

            const identification = await identifier.identifyAsync('/music/track.mp3', '');

            expect(identification).toBeUndefined();
            musicBrainzApiMock.verify((x) => x.getRecordingAsync(It.isAny()), Times.never());
        });

        it('should reject when the AcoustID lookup fails', async () => {
            acoustIdApiMock.setup((x) => x.lookupAsync(It.isAny(), It.isAny())).returns(() => Promise.reject(new Error('invalid API key')));

            await expect(identifier.identifyAsync('/music/track.mp3', '')).rejects.toThrow('invalid API key');
        });
    });

    describe('the releases', () => {
        it('should describe the recording as it appears on each release', async () => {
            givenAcoustIdResults(new AcoustIdResult('acoustid-1', 0.97, [new AcoustIdRecording('recording-1', 102)]));
            givenRecordings(createRecording());

            const { releases } = await identifyAsync();

            expect(releases.length).toEqual(1);
            expect(releases[0].releaseId).toEqual('release-cd-gb');
            expect(releases[0].tags).toMatchObject({
                title: 'Grateful Song',
                artists: ['Villagers'],
                acoustId: 'acoustid-1',
                mbRecordingId: 'recording-1',
                mbReleaseId: 'release-cd-gb',
                mbReleaseGroupId: 'release-group-1',
                mbReleaseTrackId: 'release-track-1',
                album: '{Awayland}',
                albumArtist: 'Villagers',
                albumArtists: ['Villagers'],
                mbAlbumArtistId: ['villagers-id'],
                date: '2013-01-14',
                track: { no: 9, of: 11 },
                disk: { no: 1 },
                releaseType: ['album'],
                releaseStatus: 'official',
                releaseCountry: 'GB',
                media: 'CD',
                barcode: '5414939352451',
            });
        });

        it('should order official albums first, then EPs, singles and other albums, then by year', async () => {
            givenAcoustIdResults(new AcoustIdResult('acoustid-1', 0.97, [new AcoustIdRecording('recording-1', 102)]));
            givenRecordings(
                createRecording({
                    releases: [
                        createRelease({ id: 'promo', status: 'Promotion' }),
                        createRelease({
                            id: 'compilation',
                            'release-group': { 'primary-type': 'Album', 'secondary-types': ['Compilation'] } as never,
                        }),
                        createRelease({ id: 'single', 'release-group': { 'primary-type': 'Single' } as never }),
                        createRelease({ id: 'album-2020', date: '2020' }),
                        createRelease({ id: 'album-undated', date: undefined }),
                        createRelease({ id: 'album-2013', date: '2013' }),
                    ],
                }),
            );

            const { releases } = await identifyAsync('');

            expect(releases.map((release) => release.releaseId)).toEqual([
                'album-2013',
                'album-2020',
                'album-undated',
                'single',
                'compilation',
                'promo',
            ]);
        });

        it('should take the album artists from the recording when the release credits none', async () => {
            givenAcoustIdResults(new AcoustIdResult('acoustid-1', 0.97, [new AcoustIdRecording('recording-1', 102)]));
            givenRecordings(createRecording({ releases: [createRelease({ 'artist-credit': [] })] }));

            const { releases } = await identifyAsync();

            expect(releases[0].tags.albumArtists).toEqual(['Villagers']);
            expect(releases[0].tags.mbAlbumArtistId).toEqual(['villagers-id']);
        });
    });

    describe('the agreed release', () => {
        it('should give what all editions of the track’s album agree on, and not what tells them apart', async () => {
            givenAcoustIdResults(new AcoustIdResult('acoustid-1', 0.97, [new AcoustIdRecording('recording-1', 102)]));
            givenRecordings(
                createRecording({
                    releases: [
                        createRelease(),
                        createRelease(
                            { id: 'release-digital', country: 'XW', barcode: '' },
                            {
                                format: 'Digital Media',
                                'track-count': 16,
                                tracks: [{ id: 'release-track-2', position: 9, title: 'Grateful Song' }],
                            },
                        ),
                        createRelease({ id: 'other-album', title: 'Best of Villagers', date: '2020' }, { position: 2 }),
                    ],
                }),
            );

            const { agreedRelease } = await identifyAsync('{Awayland}');

            expect(agreedRelease).toMatchObject({
                mbRecordingId: 'recording-1',
                mbReleaseGroupId: 'release-group-1',
                album: '{Awayland}',
                albumArtists: ['Villagers'],
                mbAlbumArtistId: ['villagers-id'],
                date: '2013-01-14',
                track: { no: 9 },
                disk: { no: 1 },
                releaseType: ['album'],
                releaseStatus: 'official',
            });
            for (const key of ['mbReleaseId', 'mbReleaseTrackId', 'releaseCountry', 'media', 'barcode']) {
                expect(agreedRelease).not.toHaveProperty(key);
            }
        });

        it('should give all of the release when only one is on the track’s album', async () => {
            givenAcoustIdResults(new AcoustIdResult('acoustid-1', 0.97, [new AcoustIdRecording('recording-1', 102)]));
            givenRecordings(
                createRecording({ releases: [createRelease(), createRelease({ id: 'other-album', title: 'Best of Villagers' })] }),
            );

            const { agreedRelease } = await identifyAsync('{Awayland}');

            expect(agreedRelease.mbReleaseId).toEqual('release-cd-gb');
            expect(agreedRelease.track).toEqual({ no: 9, of: 11 });
        });

        it('should give what all releases agree on when the track has no album', async () => {
            givenAcoustIdResults(new AcoustIdResult('acoustid-1', 0.97, [new AcoustIdRecording('recording-1', 102)]));
            givenRecordings(createRecording({ releases: [createRelease(), createRelease({ id: 'release-2', date: '2014' })] }));

            const { agreedRelease } = await identifyAsync('');

            expect(agreedRelease.album).toEqual('{Awayland}');
            expect(agreedRelease).not.toHaveProperty('date');
            expect(agreedRelease).not.toHaveProperty('mbReleaseId');
        });

        it('should give nothing when no release is on the track’s album', async () => {
            givenAcoustIdResults(new AcoustIdResult('acoustid-1', 0.97, [new AcoustIdRecording('recording-1', 102)]));
            givenRecordings(createRecording());

            const { agreedRelease, releases } = await identifyAsync('Becoming a Jackal');

            expect(agreedRelease).toEqual({});
            expect(releases.length).toEqual(1);
        });

        it('should give nothing for a recording on no release', async () => {
            givenAcoustIdResults(new AcoustIdResult('acoustid-1', 0.97, [new AcoustIdRecording('recording-1', 102)]));
            givenRecordings(createRecording({ releases: [] }));

            const { agreedRelease, releases } = await identifyAsync('');

            expect(agreedRelease).toEqual({});
            expect(releases).toEqual([]);
        });
    });

    describe('getReleaseGroupCoverAsync', () => {
        it('should download the release group’s front cover', async () => {
            const cover = Buffer.from('jpeg');
            musicBrainzApiMock
                .setup((x) => x.getReleaseGroupFrontCoverUrlAsync('release-group-1'))
                .returns(() => Promise.resolve('front-1200'));
            imageProcessorMock.setup((x) => x.convertOnlineImageToBufferAsync('front-1200')).returns(() => Promise.resolve(cover));

            expect(await identifier.getReleaseGroupCoverAsync('release-group-1')).toBe(cover);
        });

        it('should give nothing when the release group has no cover', async () => {
            musicBrainzApiMock.setup((x) => x.getReleaseGroupFrontCoverUrlAsync(It.isAny())).returns(() => Promise.resolve(undefined));

            expect(await identifier.getReleaseGroupCoverAsync('release-group-1')).toBeUndefined();
            imageProcessorMock.verify((x) => x.convertOnlineImageToBufferAsync(It.isAny()), Times.never());
        });
    });
});
