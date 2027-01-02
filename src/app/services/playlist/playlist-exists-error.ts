export class PlaylistExistsError extends Error {
    public constructor(playlistPath: string) {
        super(`Playlist '${playlistPath}' already exists`);
    }
}
