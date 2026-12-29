import Database from 'better-sqlite3';
import { DatabaseFactory } from '../database-factory';
import { RadioStation } from '../entities/radio-station';
import { Migration16 } from '../migrations/migration16';
import { RadioStationRepository } from './radio-station-repository';

describe('RadioStationRepository', () => {
    let database: Database;
    let repository: RadioStationRepository;

    beforeEach(() => {
        database = new Database(':memory:');
        const migration = new Migration16();
        migration.up();
        migration.statements.forEach((statement) => database.exec(statement));
        repository = new RadioStationRepository({ create: () => database } as DatabaseFactory);
    });

    afterEach(() => database.close());

    function addStation(name: string, values: Partial<RadioStation> = {}): number {
        return repository.addRadioStation(Object.assign(new RadioStation(name, `http://host/${name}`), values));
    }

    it('adds a station and finds it by its source URL', () => {
        const id = addStation('one', { genre: 'ambient', bitrate: 128, isSaved: 1 });

        const station = repository.getRadioStationBySourceUrl('http://host/one');

        expect(station).toEqual(
            expect.objectContaining({ radioStationId: id, name: 'one', genre: 'ambient', bitrate: 128, isSaved: 1, isFavorite: 0 }),
        );
    });

    it('does not add the same source URL twice', () => {
        addStation('one');

        expect(() => addStation('one')).toThrow();
    });

    it('returns only saved stations, sorted by name ignoring case', () => {
        addStation('beta', { isSaved: 1 });
        addStation('Alpha', { isSaved: 1 });
        addStation('played', { dateLastPlayed: 5 });

        expect(repository.getSavedRadioStations().map((x) => x.name)).toEqual(['Alpha', 'beta']);
    });

    it('returns the most recently played stations first', () => {
        addStation('old', { dateLastPlayed: 1 });
        addStation('never');
        addStation('new', { dateLastPlayed: 3 });
        addStation('middle', { dateLastPlayed: 2 });

        expect(repository.getRecentlyPlayedRadioStations(2).map((x) => x.name)).toEqual(['new', 'middle']);
    });

    it('updates a station', () => {
        addStation('one');
        const station = repository.getRadioStationBySourceUrl('http://host/one')!;
        station.name = 'renamed';
        station.isFavorite = 1;

        repository.updateRadioStation(station);

        expect(repository.getRadioStationBySourceUrl('http://host/one')).toEqual(station);
    });

    it('deletes a station', () => {
        const id = addStation('one', { isSaved: 1 });

        repository.deleteRadioStation(id);

        expect(repository.getSavedRadioStations()).toEqual([]);
    });
});
