import { Migration } from '../migration';

export class Migration16 extends Migration {
    public id: number = 16;
    public name: string = 'Migration16';

    public up(): void {
        this.sql(
            'CREATE TABLE RadioStation (' +
                'RadioStationID INTEGER PRIMARY KEY AUTOINCREMENT, ' +
                'Name TEXT NOT NULL, ' +
                'SourceUrl TEXT NOT NULL UNIQUE, ' +
                'RadioBrowserUuid TEXT, ' +
                'Genre TEXT, ' +
                'Country TEXT, ' +
                'Codec TEXT, ' +
                'Bitrate INTEGER, ' +
                'HomepageUrl TEXT, ' +
                'ImageUrl TEXT, ' +
                'IsSaved INTEGER NOT NULL, ' +
                'IsFavorite INTEGER NOT NULL, ' +
                'DateAdded INTEGER, ' +
                'DateLastPlayed INTEGER);',
        );
    }
}
