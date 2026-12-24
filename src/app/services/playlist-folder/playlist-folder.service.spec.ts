import { IMock, It, Mock, Times } from 'typemoq';
import { FileAccessBase } from '../../common/io/file-access.base';
import { TextSanitizer } from '../../common/text-sanitizer';
import { PlaylistFileManager } from '../playlist/playlist-file-manager';
import { PlaylistModel } from '../playlist/playlist-model';
import { PlaylistServiceBase } from '../playlist/playlist.service.base';
import { PlaylistFolderModel } from './playlist-folder-model';
import { PlaylistFolderModelFactory } from './playlist-folder-model-factory';
import { PlaylistFolderService } from './playlist-folder.service';

describe('PlaylistFolderService', () => {
    let fileAccessMock: IMock<FileAccessBase>;
    let playlistFileManagerMock: IMock<PlaylistFileManager>;
    let service: PlaylistFolderService;
    let timesChanged: number;

    const playlistFolder: PlaylistFolderModel = new PlaylistFolderModel('Folder', '/Playlists/Folder', true);
    const playlist1: PlaylistModel = new PlaylistModel('One', 'Folder', '/Playlists/Folder/One.m3u', '/Playlists/Folder/One.png', false);
    const playlist2: PlaylistModel = new PlaylistModel('Two', 'Folder', '/Playlists/Folder/Two.dspl', '', true);

    beforeEach(() => {
        fileAccessMock = Mock.ofType<FileAccessBase>();
        playlistFileManagerMock = Mock.ofType<PlaylistFileManager>();
        playlistFileManagerMock
            .setup((x) => x.getPlaylistsInPathAsync(playlistFolder.path))
            .returns(() => Promise.resolve([playlist1, playlist2]));

        service = new PlaylistFolderService(
            Mock.ofType<PlaylistServiceBase>().object,
            Mock.ofType<PlaylistFolderModelFactory>().object,
            fileAccessMock.object,
            Mock.ofType<TextSanitizer>().object,
            playlistFileManagerMock.object,
        );

        timesChanged = 0;
        service.playlistFoldersChanged$.subscribe(() => timesChanged++);
    });

    describe('deletePlaylistFolderAsync', () => {
        it.each([true, false])(
            'should delete the playlists first, and return if the folder is deleted (%s)',
            async (isFolderDeleted: boolean) => {
                // Arrange
                const calls: string[] = [];
                playlistFileManagerMock
                    .setup((x) => x.deletePlaylistAsync(It.isAny()))
                    .callback((playlist: PlaylistModel) => calls.push(playlist.path))
                    .returns(() => Promise.resolve());
                fileAccessMock
                    .setup((x) => x.deleteDirectoryIfEmptyAsync(It.isAny()))
                    .callback((path: string) => calls.push(path))
                    .returns(() => Promise.resolve(isFolderDeleted));

                // Act
                const result: boolean = await service.deletePlaylistFolderAsync(playlistFolder);

                // Assert
                expect(result).toEqual(isFolderDeleted);
                expect(calls).toEqual([playlist1.path, playlist2.path, playlistFolder.path]);
                expect(timesChanged).toEqual(1);
            },
        );

        it('should keep the folder if a playlist cannot be deleted', async () => {
            // Arrange
            playlistFileManagerMock.setup((x) => x.deletePlaylistAsync(playlist1)).returns(() => Promise.reject(new Error('No access')));

            // Act, Assert
            await expect(service.deletePlaylistFolderAsync(playlistFolder)).rejects.toThrow('No access');
            fileAccessMock.verify((x) => x.deleteDirectoryIfEmptyAsync(It.isAny()), Times.never());
        });
    });
});
