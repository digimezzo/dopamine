import { Migration } from '../migration';

export class Migration17 extends Migration {
    public id: number = 17;
    public name: string = 'Migration17';

    public up(): void {
        this.sql('ALTER TABLE RadioStation ADD COLUMN SecondsPlayed INTEGER NOT NULL DEFAULT 0;');
    }
}
