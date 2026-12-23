import { Injectable } from '@angular/core';
import { createHash, randomBytes } from 'crypto';
import { LyricsSourceType } from '../../common/api/lyrics/lyrics-source-type';
import { DesktopBase } from '../../common/io/desktop.base';
import { FileAccessBase } from '../../common/io/file-access.base';
import { Logger } from '../../common/logger';
import { TextSanitizer } from '../../common/text-sanitizer';
import { StringUtils } from '../../common/utils/string-utils';
import { TrackModel } from '../track/track-model';
import { LyricsModel } from './lyrics-model';

interface CachedLyrics {
    sourceName: string;
    text: string;
    textLines?: string[];
    startTimeStamps?: number[];
}

@Injectable({ providedIn: 'root' })
export class LyricsCache {
    public constructor(
        private textSanitizer: TextSanitizer,
        private desktop: DesktopBase,
        private logger: Logger,
        private fileAccess: FileAccessBase,
    ) {}

    public async getLyricsAsync(track: TrackModel): Promise<LyricsModel> {
        try {
            const paths = await this.getCachePathsAsync(track);

            if (paths !== undefined) {
                let entry: unknown;

                try {
                    entry = await this.fileAccess.getFileContentAsJsonAsync<unknown>(paths.readable);
                } catch (e: unknown) {
                    if ((e as NodeJS.ErrnoException | undefined)?.code !== 'ENOENT') {
                        throw e;
                    }

                    entry = await this.fileAccess.getFileContentAsJsonAsync<unknown>(paths.legacy);
                }

                if (this.isCachedLyrics(entry) && !StringUtils.isNullOrWhiteSpace(entry.text)) {
                    if (Array.isArray(entry.textLines) && Array.isArray(entry.startTimeStamps)) {
                        return LyricsModel.timed(
                            track,
                            entry.sourceName,
                            LyricsSourceType.online,
                            entry.text,
                            entry.textLines,
                            entry.startTimeStamps,
                        );
                    }

                    return LyricsModel.plain(track, entry.sourceName, LyricsSourceType.online, entry.text);
                }
            }
        } catch (e: unknown) {
            if ((e as NodeJS.ErrnoException | undefined)?.code !== 'ENOENT') {
                this.logger.error(e, 'Could not read cached lyrics', 'LyricsCache', 'getLyricsAsync');
            }
        }

        return LyricsModel.empty(track);
    }

    public async saveLyricsAsync(track: TrackModel, lyrics: LyricsModel): Promise<void> {
        if (lyrics.sourceType !== LyricsSourceType.online || StringUtils.isNullOrWhiteSpace(lyrics.plainText)) {
            return;
        }

        try {
            const paths = await this.getCachePathsAsync(track);

            if (paths === undefined) {
                return;
            }

            const cachePath = paths.readable;
            await this.fileAccess.createFullDirectoryPathIfDoesNotExistAsync(this.fileAccess.getDirectoryPath(cachePath));
            const tempPath = `${cachePath}.${randomBytes(8).toString('hex')}.tmp`;
            const entry: CachedLyrics = {
                sourceName: lyrics.sourceName,
                text: lyrics.plainText,
                textLines: lyrics.textLines,
                startTimeStamps: lyrics.startTimeStamps,
            };

            try {
                await this.fileAccess.writeJsonToFileAsync(tempPath, entry);
                this.fileAccess.renameFileOrDirectory(tempPath, cachePath);
            } finally {
                await this.fileAccess.deleteFileIfExistsAsync(tempPath);
            }
        } catch (e: unknown) {
            this.logger.error(e, 'Could not save downloaded lyrics', 'LyricsCache', 'saveLyricsAsync');
        }
    }

    private isCachedLyrics(value: unknown): value is CachedLyrics {
        if (typeof value !== 'object' || value === null) {
            return false;
        }

        const candidate = value as Partial<Record<keyof CachedLyrics, unknown>>;

        return typeof candidate.sourceName === 'string' && typeof candidate.text === 'string';
    }

    private async getCachePathsAsync(track: TrackModel): Promise<{ readable: string; legacy: string } | undefined> {
        const artist = track.rawFirstArtist;
        const title = track.rawTitle;

        if (StringUtils.isNullOrWhiteSpace(artist) || StringUtils.isNullOrWhiteSpace(title)) {
            return undefined;
        }

        // Use song tags so a re-scan or a moved file can find the same entry.
        const tags = [artist, title, track.rawAlbumTitle].map((tag) => tag.trim().normalize('NFC'));
        const key = createHash('sha256').update(JSON.stringify(tags)).digest('hex');
        const sanitizedName = this.textSanitizer.sanitize(tags.filter((tag) => tag.length > 0).join(' - '));
        let name = '';

        // Leave room for the hash, extension and temporary file suffix within a 255-byte filename.
        for (const character of sanitizedName) {
            if (Buffer.byteLength(name + character, 'utf8') > 200) {
                break;
            }

            name += character;
        }

        name = this.textSanitizer.sanitize(name);

        if (name.length === 0) {
            name = 'lyrics';
        }
        const musicDirectory = this.desktop.getMusicDirectory();
        const directory =
            !StringUtils.isNullOrWhiteSpace(musicDirectory) && (await this.fileAccess.pathExistsAsync(musicDirectory))
                ? this.fileAccess.joinPath([musicDirectory, 'Dopamine', 'Lyrics'])
                : this.fileAccess.joinPath([this.desktop.getApplicationDataDirectory(), 'Lyrics']);

        return {
            readable: this.fileAccess.joinPath([directory, `${name} - ${key.substring(0, 16)}.json`]),
            legacy: this.fileAccess.joinPath([directory, `${key}.json`]),
        };
    }
}
