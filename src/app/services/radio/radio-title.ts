// A song title as sent by a station, usually "Artist - Title"
export class RadioTitle {
    public readonly artist: string = '';
    public readonly title: string;

    public constructor(public readonly rawTitle: string) {
        const separator: string = ' - ';
        const index: number = rawTitle.indexOf(separator);
        const artist: string = rawTitle.substring(0, index).trim();
        const title: string = rawTitle.substring(index + separator.length).trim();

        if (index > -1 && artist !== '' && title !== '') {
            this.artist = artist;
            this.title = title;
        } else {
            this.title = rawTitle;
        }
    }
}
