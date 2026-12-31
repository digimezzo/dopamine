export class RadioStation {
    public constructor(
        public name: string,
        // The URL as it was added: a stream, .pls or .m3u URL
        public sourceUrl: string,
    ) {}

    public radioStationId: number;
    public radioBrowserUuid: string = '';
    public genre: string = '';
    public country: string = '';
    public codec: string = '';
    public bitrate: number = 0;
    public homepageUrl: string = '';
    public imageUrl: string = '';
    // 0 for stations which are only remembered because they were played
    public isSaved: number = 0;
    public isFavorite: number = 0;
    public dateAdded: number = 0;
    public dateLastPlayed: number = 0;
    // Only changed by adding to it, so that saving an outdated copy of a station cannot overwrite it
    public secondsPlayed: number = 0;
}
