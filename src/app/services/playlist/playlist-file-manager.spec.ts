import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { Mock } from 'typemoq';
import { ApplicationPaths } from '../../common/application/application-paths';
import { Constants } from '../../common/application/constants';
import { DateTime } from '../../common/date-time';
import { GuidFactory } from '../../common/guid.factory';
import { DesktopBase } from '../../common/io/desktop.base';
import { FileAccess } from '../../common/io/file-access';
import { Logger } from '../../common/logger';
import { FileValidator } from '../../common/validation/file-validator';
import { TranslatorServiceBase } from '../translator/translator.service.base';
import { PlaylistFileManager } from './playlist-file-manager';
import { PlaylistModel } from './playlist-model';
import { PlaylistModelFactory } from './playlist-model-factory';
import { PlaylistExistsError } from './playlist-exists-error';
import { PlaylistFolderModel } from '../playlist-folder/playlist-folder-model';

// These tests use real files, because the order in which files are copied and deleted matters.
describe('PlaylistFileManager', () => {
    const guid1: string = '22057bd2-ae37-49fc-8250-90d236bf2c82';
    const guid2: string = 'c17540cc-af0b-41a7-bf20-f40d81c76d57';
    const guid3: string = 'e832ec3f-0562-45e5-bf19-30a40c39c38d';

    let directory: string;
    let manager: PlaylistFileManager;

    beforeEach(() => {
        directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dopamine-playlists-'));

        const fileAccess: FileAccess = new FileAccess(new DateTime());
        manager = new PlaylistFileManager(
            new PlaylistModelFactory(Mock.ofType<TranslatorServiceBase>().object, fileAccess),
            new GuidFactory(),
            new FileValidator(fileAccess),
            Mock.ofType<ApplicationPaths>().object,
            Mock.ofType<DesktopBase>().object,
            fileAccess,
            Mock.ofType<Logger>().object,
        );
    });

    afterEach(() => {
        fs.rmSync(directory, { recursive: true });
    });

    function createFile(name: string, modifiedSeconds: number = 1000): string {
        const filePath: string = path.join(directory, name);
        fs.writeFileSync(filePath, name);
        fs.utimesSync(filePath, modifiedSeconds, modifiedSeconds);

        return filePath;
    }

    async function getPlaylistAsync(name: string): Promise<PlaylistModel> {
        return (await manager.getPlaylistsInPathAsync(directory)).find((x) => x.name === name)!;
    }

    describe('getPlaylistsInPathAsync', () => {
        it.each(['Rock.png', 'Rock.JPG', 'Rock.jpeg', 'Rock.bmp', `Rock-${guid1}-.jpg`])(
            'should use %s as image',
            async (imageName: string) => {
                createFile('Rock.m3u');
                const imagePath: string = createFile(imageName);

                expect((await getPlaylistAsync('Rock')).imagePath).toEqual(imagePath);
            },
        );

        it.each(['Rocket.jpg', 'Rock 2.jpg', 'Rock-live.jpg', `Rock 2-${guid1}-.jpg`, 'Rock.txt'])(
            'should not use %s as image',
            async (imageName: string) => {
                createFile('Rock.m3u');
                createFile(imageName);

                expect((await getPlaylistAsync('Rock')).imagePath).toEqual(Constants.emptyImage);
            },
        );

        it('should use the newest image, also if it is not next to the playlist', async () => {
            createFile('Rock.m3u');
            createFile(`Rock-${guid1}-.bmp`, 1000);
            const newestImagePath: string = createFile(`Rock-${guid2}-.jpg`, 3000);
            createFile(`Rock-${guid3}-.bmp`, 2000);

            expect((await getPlaylistAsync('Rock')).imagePath).toEqual(newestImagePath);
        });
    });

    describe('createPlaylist', () => {
        const folder: PlaylistFolderModel = {
            get path(): string {
                return directory;
            },
        } as PlaylistFolderModel;

        it('should not reuse a playlist which has the same name', () => {
            createFile('Rock.m3u');

            expect(() => manager.createPlaylist(folder, 'Rock')).toThrow(PlaylistExistsError);
            expect(fs.readFileSync(path.join(directory, 'Rock.m3u'), 'utf8')).toEqual('Rock.m3u');
        });

        it('should create a playlist with a new name', () => {
            createFile('Rock.m3u');

            manager.createPlaylist(folder, 'Rock 2');

            expect(fs.existsSync(path.join(directory, 'Rock 2.m3u'))).toBeTruthy();
        });
    });

    describe('updatePlaylistAsync', () => {
        it.each(['m3u', 'dspl'])('should not replace another %s playlist when renaming', async (extension: string) => {
            createFile(`Rock.${extension}`);
            createFile(`Jazz.${extension}`);
            const imagePath: string = createFile(`Rock-${guid1}-.png`);

            await expect(manager.updatePlaylistAsync(await getPlaylistAsync('Rock'), 'Jazz', imagePath)).rejects.toThrow(
                PlaylistExistsError,
            );

            expect(fs.readFileSync(path.join(directory, `Jazz.${extension}`), 'utf8')).toEqual(`Jazz.${extension}`);
            expect(fs.readFileSync(path.join(directory, `Rock.${extension}`), 'utf8')).toEqual(`Rock.${extension}`);
            expect(fs.existsSync(imagePath)).toBeTruthy();
        });

        it('should allow changing only the case of the name', async () => {
            createFile('Rock.m3u');

            await manager.updatePlaylistAsync(await getPlaylistAsync('Rock'), 'ROCK', Constants.emptyImage);

            expect(fs.readdirSync(directory)).toEqual(['ROCK.m3u']);
        });

        it('should not touch the image if nothing changed', async () => {
            createFile('Rock.m3u');
            const imagePath: string = createFile(`Rock-${guid1}-.png`);
            const playlist: PlaylistModel = await getPlaylistAsync('Rock');

            await manager.updatePlaylistAsync(playlist, 'Rock', playlist.imagePath);

            expect((await getPlaylistAsync('Rock')).imagePath).toEqual(imagePath);
            expect(fs.readdirSync(directory)).toHaveLength(2);
        });

        it('should keep the image if the playlist is renamed', async () => {
            createFile('Rock.m3u');
            const imageName: string = `Rock-${guid1}-.png`;
            createFile(imageName);
            const playlist: PlaylistModel = await getPlaylistAsync('Rock');

            await manager.updatePlaylistAsync(playlist, 'Jazz', playlist.imagePath);

            const { imagePath } = await getPlaylistAsync('Jazz');
            expect(fs.readFileSync(imagePath, 'utf8')).toEqual(imageName);
            expect(fs.readdirSync(directory)).toHaveLength(2);
        });

        it('should replace all old images by a new image', async () => {
            createFile('Rock.m3u');
            createFile('Rocket.jpg');
            createFile(`Rock-${guid1}-.png`);
            createFile(`Rock-${guid2}-.bmp`);
            const newImagePath: string = createFile('selected.jpg');

            await manager.updatePlaylistAsync(await getPlaylistAsync('Rock'), 'Rock', newImagePath);

            const { imagePath } = await getPlaylistAsync('Rock');
            expect(fs.readFileSync(imagePath, 'utf8')).toEqual('selected.jpg');
            expect(fs.readdirSync(directory).sort()).toEqual([path.basename(imagePath), 'Rock.m3u', 'Rocket.jpg', 'selected.jpg'].sort());
        });

        it('should keep the old image if the new image cannot be copied', async () => {
            createFile('Rock.m3u');
            const oldImagePath: string = createFile(`Rock-${guid1}-.png`);

            await expect(
                manager.updatePlaylistAsync(await getPlaylistAsync('Rock'), 'Rock', path.join(directory, 'missing.jpg')),
            ).rejects.toThrow();

            expect(fs.existsSync(oldImagePath)).toBeTruthy();
        });

        it('should remove the image', async () => {
            createFile('Rock.m3u');
            createFile(`Rock-${guid1}-.png`);

            await manager.updatePlaylistAsync(await getPlaylistAsync('Rock'), 'Rock', Constants.emptyImage);

            expect(fs.readdirSync(directory)).toEqual(['Rock.m3u']);
        });
    });

    describe('deletePlaylistAsync', () => {
        it('should delete the playlist and its images, and keep other files', async () => {
            createFile('C.m3u');
            createFile(`C-${guid1}-.png`);
            createFile(`C-${guid2}-.bmp`);
            createFile('Cover.jpg');

            await manager.deletePlaylistAsync(await getPlaylistAsync('C'));

            expect(fs.readdirSync(directory)).toEqual(['Cover.jpg']);
        });
    });
});
