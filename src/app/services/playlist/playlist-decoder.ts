import { Injectable } from '@angular/core';
import { FileFormats } from '../../common/application/file-formats';
import { StringUtils } from '../../common/utils/string-utils';
import { PlaylistEntry } from './playlist-entry';
import { FileAccessBase } from '../../common/io/file-access.base';

@Injectable()
export class PlaylistDecoder {
    public constructor(private fileAccess: FileAccessBase) {}

    public async decodePlaylistAsync(playlistPath: string): Promise<PlaylistEntry[]> {
        let playlistEntries: PlaylistEntry[] = [];

        const fileExtension: string = this.fileAccess.getFileExtension(playlistPath).toLowerCase();

        if (fileExtension === FileFormats.m3u || fileExtension === FileFormats.m3u8) {
            playlistEntries = await this.decodeM3uPlaylistAsync(playlistPath);
        }

        return playlistEntries;
    }

    private async decodeM3uPlaylistAsync(playlistPath: string): Promise<PlaylistEntry[]> {
        const playlistEntries: PlaylistEntry[] = [];
        const fileLines: string[] = await this.readPlaylistLinesAsync(playlistPath);

        for (const fileLine of fileLines) {
            // We don't process empty lines and lines containing comments
            if (!StringUtils.isNullOrWhiteSpace(fileLine) && !fileLine.startsWith('#')) {
                const fullTrackPath: string = this.ensureFullTrackPath(playlistPath, fileLine);

                if (!StringUtils.isNullOrWhiteSpace(fullTrackPath)) {
                    playlistEntries.push(new PlaylistEntry(fileLine, fullTrackPath));
                }
            }
        }

        return playlistEntries;
    }

    private async readPlaylistLinesAsync(playlistPath: string): Promise<string[]> {
        const fileContent: Buffer = await this.fileAccess.getFileContentAsBufferAsync(playlistPath);

        // Lines are decoded one by one, because adding tracks appends UTF-8 lines to playlists which can have another encoding.
        return fileContent
            .toString('latin1')
            .split(/\r\n|\n|\r/)
            .map((line) => this.decodeLine(Buffer.from(line, 'latin1')));
    }

    private decodeLine(line: Buffer): string {
        try {
            return new TextDecoder('utf-8', { fatal: true }).decode(line);
        } catch {
            return new TextDecoder('windows-1252').decode(line);
        }
    }

    private ensureFullTrackPath(playlistPath: string, trackPath: string): string {
        let fullTrackPath: string = '';
        const playlistDirectory: string = this.fileAccess.getDirectoryPath(playlistPath);

        if (this.fileAccess.isAbsolutePath(trackPath)) {
            fullTrackPath = trackPath;
        } else {
            fullTrackPath = this.fileAccess.generateFullPath(playlistDirectory, trackPath);
        }

        return fullTrackPath;
    }
}
