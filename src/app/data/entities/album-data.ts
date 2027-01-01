export class AlbumData {
    public representativeTrackPath?: string | null;
    public albumTitle: string | undefined;
    public albumArtists: string | undefined;
    public artists: string | undefined;
    public albumKey: string;
    public artworkId: string | undefined;
    public year: number | undefined;
    public genres: string | undefined;
    public dateFileCreated: number | undefined;
    public dateAdded: number | undefined;
    public dateLastPlayed: number | undefined;
    public totalDuration: number;
    public playCount: number | undefined;
}
