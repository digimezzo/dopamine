import { AlbumModel } from '../../services/album/album-model';
import { AlbumSorter } from './album-sorter';
import { AlbumData } from '../../data/entities/album-data';
import { IMock, Mock } from 'typemoq';
import { TranslatorServiceBase } from '../../services/translator/translator.service.base';
import { ApplicationPaths } from '../application/application-paths';
import { Logger } from '../logger';

describe('AlbumSorter', () => {
    let albumModel1: AlbumModel;
    let albumModel2: AlbumModel;
    let albumModel3: AlbumModel;
    let albumModel4: AlbumModel;
    let albumModel5: AlbumModel;
    let albumModel6: AlbumModel;
    let albumModel7: AlbumModel;
    let albumModel8: AlbumModel;
    let albumModel9: AlbumModel;
    let albumModel10: AlbumModel;

    let translatorServiceMock: IMock<TranslatorServiceBase>;
    let applicationPathsMock: IMock<ApplicationPaths>;
    let loggerMock: IMock<Logger>;

    let albumSorter: AlbumSorter;
    let albums: AlbumModel[];

    function createAlbumModel(
        albumTitle: string,
        albumArtists: string[],
        artists: string[],
        year: number,
        dateFileCreated: number,
        dateAdded: number,
        dateLastPlayed: number,
        representativeTrackPath?: string,
    ): AlbumModel {
        const albumData: AlbumData = new AlbumData();
        albumData.representativeTrackPath = representativeTrackPath;
        albumData.albumTitle = albumTitle;
        albumData.albumArtists = albumArtists.map((x) => `;${x};`).join('');
        albumData.artists = artists.map((x) => `;${x};`).join('');
        albumData.albumKey = `;${albumTitle};;${albumArtists[0]}`;
        albumData.artworkId = '';
        albumData.year = year;
        albumData.dateFileCreated = dateFileCreated;
        albumData.dateAdded = dateAdded;
        albumData.dateLastPlayed = dateLastPlayed;

        return new AlbumModel(albumData, translatorServiceMock.object, applicationPathsMock.object);
    }

    it('should sort albums shortest first and break duration ties by title', () => {
        function album(albumTitle: string, totalDuration: number): AlbumModel {
            const data = Object.assign(new AlbumData(), { albumTitle, totalDuration });
            return new AlbumModel(data, translatorServiceMock.object, applicationPathsMock.object);
        }

        const double = album('Double', 180000);
        const single = album('Single', 120000);
        const tied = album('Another single', 120000);
        expect(albumSorter.sortByDuration([double, single, tied, albumModel1])).toEqual([albumModel1, tied, single, double]);
    });

    beforeEach(() => {
        translatorServiceMock = Mock.ofType<TranslatorServiceBase>();
        applicationPathsMock = Mock.ofType<ApplicationPaths>();
        loggerMock = Mock.ofType<Logger>();

        albumModel1 = createAlbumModel('Album 1', ['Artist 10'], ['Artist 1'], 2001, 10, 1, 2);
        albumModel2 = createAlbumModel('Album 2', ['Artist 2'], ['Artist 2'], 2002, 9, 2, 1);
        albumModel3 = createAlbumModel('Album 3', ['Artist 3'], ['Artist 3'], 2003, 8, 3, 3);
        albumModel4 = createAlbumModel('Album 4', ['Artist 4'], ['Artist 4'], 2004, 7, 4, 4);
        albumModel5 = createAlbumModel('Album 5', ['Artist 5'], ['Artist 5'], 2006, 6, 5, 5);
        albumModel6 = createAlbumModel('Album 6', ['Artist 6'], ['Artist 6'], 2005, 1, 10, 6);
        albumModel7 = createAlbumModel('Album 7', ['Artist 7'], ['Artist 7'], 2007, 2, 9, 7);
        albumModel8 = createAlbumModel('Album 8', ['Artist 8'], ['Artist 8'], 2008, 3, 8, 8);
        albumModel9 = createAlbumModel('Album 9', ['Artist 9'], ['Artist 9'], 2009, 4, 7, 10);
        albumModel10 = createAlbumModel('Album 10', ['Artist 1'], ['Artist 10'], 2010, 5, 6, 9);

        albums = [
            albumModel2,
            albumModel10,
            albumModel6,
            albumModel4,
            albumModel9,
            albumModel8,
            albumModel1,
            albumModel7,
            albumModel5,
            albumModel3,
        ];

        albumSorter = new AlbumSorter(loggerMock.object);
    });

    describe('sortByAlbumTitleAscending', () => {
        it('should return an empty collection when undefined is provided', () => {
            // Arrange

            // Act
            const sortedAlbums: AlbumModel[] = albumSorter.sortByAlbumTitleAscending(undefined);

            // Assert
            expect(sortedAlbums.length).toEqual(0);
        });

        it('should return an empty collection if empty is provided', () => {
            // Arrange

            // Act
            const sortedAlbums: AlbumModel[] = albumSorter.sortByAlbumTitleAscending([]);

            // Assert
            expect(sortedAlbums.length).toEqual(0);
        });

        it('should sort by album title ascending', () => {
            // Arrange

            // Act
            const sortedAlbums: AlbumModel[] = albumSorter.sortByAlbumTitleAscending(albums);

            // Assert
            expect(sortedAlbums[0]).toBe(albumModel1);
            expect(sortedAlbums[1]).toBe(albumModel2);
            expect(sortedAlbums[2]).toBe(albumModel3);
            expect(sortedAlbums[3]).toBe(albumModel4);
            expect(sortedAlbums[4]).toBe(albumModel5);
            expect(sortedAlbums[5]).toBe(albumModel6);
            expect(sortedAlbums[6]).toBe(albumModel7);
            expect(sortedAlbums[7]).toBe(albumModel8);
            expect(sortedAlbums[8]).toBe(albumModel9);
            expect(sortedAlbums[9]).toBe(albumModel10);
        });
    });

    describe('sortByAlbumTitleDescending', () => {
        it('should return an empty collection when undefined is provided', () => {
            // Arrange

            // Act
            const sortedAlbums: AlbumModel[] = albumSorter.sortByAlbumTitleDescending(undefined);

            // Assert
            expect(sortedAlbums.length).toEqual(0);
        });

        it('should return an empty collection if empty is provided', () => {
            // Arrange

            // Act
            const sortedAlbums: AlbumModel[] = albumSorter.sortByAlbumTitleDescending([]);

            // Assert
            expect(sortedAlbums.length).toEqual(0);
        });

        it('should sort by album title descending', () => {
            // Arrange

            // Act
            const sortedAlbums: AlbumModel[] = albumSorter.sortByAlbumTitleDescending(albums);

            // Assert
            expect(sortedAlbums[0]).toBe(albumModel10);
            expect(sortedAlbums[1]).toBe(albumModel9);
            expect(sortedAlbums[2]).toBe(albumModel8);
            expect(sortedAlbums[3]).toBe(albumModel7);
            expect(sortedAlbums[4]).toBe(albumModel6);
            expect(sortedAlbums[5]).toBe(albumModel5);
            expect(sortedAlbums[6]).toBe(albumModel4);
            expect(sortedAlbums[7]).toBe(albumModel3);
            expect(sortedAlbums[8]).toBe(albumModel2);
            expect(sortedAlbums[9]).toBe(albumModel1);
        });
    });

    describe('sortByDateAdded', () => {
        it('should return an empty collection when undefined is provided', () => {
            // Arrange

            // Act
            const sortedAlbums: AlbumModel[] = albumSorter.sortByDateAdded(undefined);

            // Assert
            expect(sortedAlbums.length).toEqual(0);
        });

        it('should return an empty collection if empty is provided', () => {
            // Arrange

            // Act
            const sortedAlbums: AlbumModel[] = albumSorter.sortByDateAdded([]);

            // Assert
            expect(sortedAlbums.length).toEqual(0);
        });

        it('should sort by date added', () => {
            // Arrange

            // Act
            const sortedAlbums: AlbumModel[] = albumSorter.sortByDateAdded(albums);

            // Assert
            expect(sortedAlbums[0]).toBe(albumModel6);
            expect(sortedAlbums[1]).toBe(albumModel7);
            expect(sortedAlbums[2]).toBe(albumModel8);
            expect(sortedAlbums[3]).toBe(albumModel9);
            expect(sortedAlbums[4]).toBe(albumModel10);
            expect(sortedAlbums[5]).toBe(albumModel5);
            expect(sortedAlbums[6]).toBe(albumModel4);
            expect(sortedAlbums[7]).toBe(albumModel3);
            expect(sortedAlbums[8]).toBe(albumModel2);
            expect(sortedAlbums[9]).toBe(albumModel1);
        });
    });

    describe('sortByDateCreated', () => {
        it('should return an empty collection when undefined is provided', () => {
            // Arrange

            // Act
            const sortedAlbums: AlbumModel[] = albumSorter.sortByDateCreated(undefined);

            // Assert
            expect(sortedAlbums.length).toEqual(0);
        });

        it('should return an empty collection if empty is provided', () => {
            // Arrange

            // Act
            const sortedAlbums: AlbumModel[] = albumSorter.sortByDateCreated([]);

            // Assert
            expect(sortedAlbums.length).toEqual(0);
        });

        it('should sort by date created', () => {
            // Arrange

            // Act
            const sortedAlbums: AlbumModel[] = albumSorter.sortByDateCreated(albums);

            // Assert
            expect(sortedAlbums[0]).toBe(albumModel1);
            expect(sortedAlbums[1]).toBe(albumModel2);
            expect(sortedAlbums[2]).toBe(albumModel3);
            expect(sortedAlbums[3]).toBe(albumModel4);
            expect(sortedAlbums[4]).toBe(albumModel5);
            expect(sortedAlbums[5]).toBe(albumModel10);
            expect(sortedAlbums[6]).toBe(albumModel9);
            expect(sortedAlbums[7]).toBe(albumModel8);
            expect(sortedAlbums[8]).toBe(albumModel7);
            expect(sortedAlbums[9]).toBe(albumModel6);
        });
    });

    describe('sortByAlbumArtist', () => {
        it('should return an empty collection when undefined is provided', () => {
            // Arrange

            // Act
            const sortedAlbums: AlbumModel[] = albumSorter.sortByAlbumArtist(undefined);

            // Assert
            expect(sortedAlbums.length).toEqual(0);
        });

        it('should return an empty collection if empty is provided', () => {
            // Arrange

            // Act
            const sortedAlbums: AlbumModel[] = albumSorter.sortByAlbumArtist([]);

            // Assert
            expect(sortedAlbums.length).toEqual(0);
        });

        it('should sort by date added', () => {
            // Arrange

            // Act
            const sortedAlbums: AlbumModel[] = albumSorter.sortByAlbumArtist(albums);

            // Assert
            expect(sortedAlbums[0]).toBe(albumModel10);
            expect(sortedAlbums[1]).toBe(albumModel2);
            expect(sortedAlbums[2]).toBe(albumModel3);
            expect(sortedAlbums[3]).toBe(albumModel4);
            expect(sortedAlbums[4]).toBe(albumModel5);
            expect(sortedAlbums[5]).toBe(albumModel6);
            expect(sortedAlbums[6]).toBe(albumModel7);
            expect(sortedAlbums[7]).toBe(albumModel8);
            expect(sortedAlbums[8]).toBe(albumModel9);
            expect(sortedAlbums[9]).toBe(albumModel1);
        });
    });

    describe('sortByFolder', () => {
        function album(title: string, folder?: string): AlbumModel {
            const path = folder ? `${folder}/track.mp3` : undefined;
            return createAlbumModel(title, [title], [], 0, 0, 0, 0, path);
        }

        it('should keep both Folder A albums before Folder B regardless of title and artist', () => {
            const albums = [album('Alpha', '/music/Folder B'), album('Zulu', '/music/Folder A'), album('Yankee', '/music/Folder A')];

            expect(albumSorter.sortByFolder(albums).map((a) => a.albumTitle)).toEqual(['Yankee', 'Zulu', 'Alpha']);
        });

        it('should sort names naturally ignoring case, group by full path and put missing folders last', () => {
            const albums = [
                album('A'),
                album('B', '/a/Disc 10'),
                album('C', '/z/disc 2'),
                album('Z', '/b/disc 2'),
                album('D', '/z/archives'),
                album('X', '/b/disc 2'),
            ];

            expect(albumSorter.sortByFolder(albums).map((a) => a.albumTitle)).toEqual(['D', 'X', 'Z', 'C', 'B', 'A']);
        });

        it('should return no albums for empty or undefined input', () => {
            expect(albumSorter.sortByFolder([])).toEqual([]);
            expect(albumSorter.sortByFolder(undefined)).toEqual([]);
        });
    });

    describe('sortByDiscography', () => {
        it('should return an empty collection when undefined is provided', () => {
            // Arrange

            // Act
            const sortedAlbums: AlbumModel[] = albumSorter.sortByDiscography(undefined);

            // Assert
            expect(sortedAlbums.length).toEqual(0);
        });

        it('should return an empty collection if empty is provided', () => {
            // Arrange

            // Act
            const sortedAlbums: AlbumModel[] = albumSorter.sortByDiscography([]);

            // Assert
            expect(sortedAlbums.length).toEqual(0);
        });

        it('should sort by album artist, then by year ascending, then by album title', () => {
            // Arrange
            const albumA1 = createAlbumModel('Zebra', ['Artist A'], ['Artist A'], 2010, 1, 1, 1);
            const albumA2 = createAlbumModel('Alpha', ['Artist A'], ['Artist A'], 1995, 1, 1, 1);
            const albumA3 = createAlbumModel('Beta', ['Artist A'], ['Artist A'], 2010, 1, 1, 1);
            const albumB1 = createAlbumModel('Gamma', ['Artist B'], ['Artist B'], 1980, 1, 1, 1);
            const albumB2 = createAlbumModel('Delta', ['artist b'], ['Artist B'], 2000, 1, 1, 1);

            // Act
            const sortedAlbums: AlbumModel[] = albumSorter.sortByDiscography([albumB2, albumA1, albumB1, albumA3, albumA2]);

            // Assert
            expect(sortedAlbums).toEqual([albumA2, albumA3, albumA1, albumB1, albumB2]);
        });
    });

    describe('sortByYearAscending', () => {
        it('should return an empty collection when undefined is provided', () => {
            // Arrange

            // Act
            const sortedAlbums: AlbumModel[] = albumSorter.sortByYearAscending(undefined);

            // Assert
            expect(sortedAlbums.length).toEqual(0);
        });

        it('should return an empty collection if empty is provided', () => {
            // Arrange

            // Act
            const sortedAlbums: AlbumModel[] = albumSorter.sortByYearAscending([]);

            // Assert
            expect(sortedAlbums.length).toEqual(0);
        });

        it('should sort by date added', () => {
            // Arrange

            // Act
            const sortedAlbums: AlbumModel[] = albumSorter.sortByYearAscending(albums);

            // Assert
            expect(sortedAlbums[0]).toBe(albumModel1);
            expect(sortedAlbums[1]).toBe(albumModel2);
            expect(sortedAlbums[2]).toBe(albumModel3);
            expect(sortedAlbums[3]).toBe(albumModel4);
            expect(sortedAlbums[4]).toBe(albumModel6);
            expect(sortedAlbums[5]).toBe(albumModel5);
            expect(sortedAlbums[6]).toBe(albumModel7);
            expect(sortedAlbums[7]).toBe(albumModel8);
            expect(sortedAlbums[8]).toBe(albumModel9);
            expect(sortedAlbums[9]).toBe(albumModel10);
        });
    });

    describe('sortByYearDescending', () => {
        it('should return an empty collection when undefined is provided', () => {
            // Arrange

            // Act
            const sortedAlbums: AlbumModel[] = albumSorter.sortByYearDescending(undefined);

            // Assert
            expect(sortedAlbums.length).toEqual(0);
        });

        it('should return an empty collection if empty is provided', () => {
            // Arrange

            // Act
            const sortedAlbums: AlbumModel[] = albumSorter.sortByYearAscending([]);

            // Assert
            expect(sortedAlbums.length).toEqual(0);
        });

        it('should sort by date added', () => {
            // Arrange

            // Act
            const sortedAlbums: AlbumModel[] = albumSorter.sortByYearDescending(albums);

            // Assert
            expect(sortedAlbums[0]).toBe(albumModel10);
            expect(sortedAlbums[1]).toBe(albumModel9);
            expect(sortedAlbums[2]).toBe(albumModel8);
            expect(sortedAlbums[3]).toBe(albumModel7);
            expect(sortedAlbums[4]).toBe(albumModel5);
            expect(sortedAlbums[5]).toBe(albumModel6);
            expect(sortedAlbums[6]).toBe(albumModel4);
            expect(sortedAlbums[7]).toBe(albumModel3);
            expect(sortedAlbums[8]).toBe(albumModel2);
            expect(sortedAlbums[9]).toBe(albumModel1);
        });
    });

    describe('sortByRecentActivity', () => {
        it('should return an empty collection when undefined is provided', () => {
            expect(albumSorter.sortByRecentActivity(undefined)).toEqual([]);
        });

        it('should sort by the most recent of date added and date last played', () => {
            // Arrange
            const activity = (dateAddedInTicks: number, dateLastPlayedInTicks: number): AlbumModel =>
                ({ dateAddedInTicks, dateLastPlayedInTicks }) as AlbumModel;
            const addedLongAgo = activity(1, 0);
            const playedRecently = activity(2, 40);
            const addedRecently = activity(30, 0);

            // Act
            const sortedAlbums: AlbumModel[] = albumSorter.sortByRecentActivity([addedLongAgo, addedRecently, playedRecently]);

            // Assert
            expect(sortedAlbums).toEqual([playedRecently, addedRecently, addedLongAgo]);
        });
    });

    describe('sortByDateLastPlayed', () => {
        it('should return an empty collection when undefined is provided', () => {
            // Arrange

            // Act
            const sortedAlbums: AlbumModel[] = albumSorter.sortByDateLastPlayed(undefined);

            // Assert
            expect(sortedAlbums.length).toEqual(0);
        });

        it('should return an empty collection if empty is provided', () => {
            // Arrange

            // Act
            const sortedAlbums: AlbumModel[] = albumSorter.sortByDateLastPlayed([]);

            // Assert
            expect(sortedAlbums.length).toEqual(0);
        });

        it('should sort by date added', () => {
            // Arrange

            // Act
            const sortedAlbums: AlbumModel[] = albumSorter.sortByDateLastPlayed(albums);

            // Assert
            expect(sortedAlbums[0]).toBe(albumModel9);
            expect(sortedAlbums[1]).toBe(albumModel10);
            expect(sortedAlbums[2]).toBe(albumModel8);
            expect(sortedAlbums[3]).toBe(albumModel7);
            expect(sortedAlbums[4]).toBe(albumModel6);
            expect(sortedAlbums[5]).toBe(albumModel5);
            expect(sortedAlbums[6]).toBe(albumModel4);
            expect(sortedAlbums[7]).toBe(albumModel3);
            expect(sortedAlbums[8]).toBe(albumModel1);
            expect(sortedAlbums[9]).toBe(albumModel2);
        });
    });
});
