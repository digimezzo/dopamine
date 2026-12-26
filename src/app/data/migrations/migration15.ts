import { Migration } from '../migration';

export class Migration15 extends Migration {
    public id: number = 15;
    public name: string = 'Migration15';

    public up(): void {
        this.sql(
            'CREATE TABLE ExcludedFolder (ExcludedFolderID INTEGER PRIMARY KEY, FolderID INTEGER NOT NULL, Path TEXT NOT NULL UNIQUE);',
        );
    }
}
