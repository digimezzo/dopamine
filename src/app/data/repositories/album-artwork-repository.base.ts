import { AlbumArtwork } from '../entities/album-artwork';

export abstract class AlbumArtworkRepositoryBase {
    public abstract getNumberOfAlbumArtwork(): number;
    public abstract getNumberOfAlbumArtworkThatHasNoTrack(albumKeyIndex: string): number;
    public abstract deleteAlbumArtworkThatHasNoTrack(albumKeyIndex: string): number;
    public abstract clearAlbumArtworkByAlbumKey(albumKey: string): void;
    public abstract deleteAlbumArtworkByAlbumKey(albumKey: string): void;
    public abstract deleteAlbumArtworkWithoutCover(): number;
    public abstract addAlbumArtwork(albumArtwork: AlbumArtwork): void;
    public abstract addAlbumArtworkIfMissing(albumArtwork: AlbumArtwork, albumKeyIndex: string): boolean;
    public abstract getAllAlbumArtwork(): AlbumArtwork[] | undefined;
    public abstract getNumberOfAlbumArtworkForTracksThatNeedAlbumArtworkIndexing(albumKeyIndex: string): number;
    public abstract deleteAlbumArtworkForTracksThatNeedAlbumArtworkIndexing(albumKeyIndex: string): number;
    public abstract clearManuallySetFlag(): void;
}
