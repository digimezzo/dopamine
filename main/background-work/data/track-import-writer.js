const { QueryParts } = require('./query-parts');

class TrackImportWriter {
    constructor(databaseFactory, trackRepository) {
        this.databaseFactory = databaseFactory;
        this.trackRepository = trackRepository;
    }

    open() {
        const database = this.databaseFactory.create();
        try {
            const insertTrack = this.trackRepository.prepareAddTrack(database);
            const findTrack = database.prepare(`${QueryParts.selectTracksQueryPart(false)} WHERE t.Path=?;`);
            const insertFolderTrack = database.prepare('INSERT INTO FolderTrack (FolderID, TrackID) VALUES (?, ?);');

            const addTrack = database.transaction((entry) => {
                this.trackRepository.addTrack(entry.track, insertTrack);
                const addedTrack = findTrack.get(entry.track.path);
                insertFolderTrack.run(entry.folderId, addedTrack.trackId);
            });

            const writeBatch = database.transaction((entries) =>
                entries.map((entry) => {
                    try {
                        addTrack(entry);
                        return { entry };
                    } catch (error) {
                        if (!database.inTransaction) {
                            throw error;
                        }
                        return { entry, error };
                    }
                }),
            );

            return {
                writeBatch,
                close: () => database.close(),
            };
        } catch (error) {
            database.close();
            throw error;
        }
    }
}

exports.TrackImportWriter = TrackImportWriter;
