import { Injectable } from '@angular/core';
import { TrackModel } from '../track/track-model';
import { ILyricsGetter } from './i-lyrics-getter';
import { ChartLyricsApi } from '../../common/api/lyrics/chart-lyrics.api';
import { LyricsModel } from './lyrics-model';
import { Lyrics } from '../../common/api/lyrics/lyrics';
import { LyricsSourceType } from '../../common/api/lyrics/lyrics-source-type';
import { Logger } from '../../common/logger';
import { StringUtils } from '../../common/utils/string-utils';
import { AZLyricsApi } from '../../common/api/lyrics/a-z-lyrics.api';
import { LrcLibApi } from '../../common/api/lyrics/lrclib.api';
import { LrcLyricsGetter } from './lrc-lyrics-getter';
import { FileAccessBase } from '../../common/io/file-access.base';

@Injectable()
export class OnlineLyricsGetter implements ILyricsGetter {
    public constructor(
        private lrcLibApi: LrcLibApi,
        private chartLyricsApi: ChartLyricsApi,
        private azLyricsApi: AZLyricsApi,
        private lrcLyricsGetter: LrcLyricsGetter,
        private fileAccess: FileAccessBase,
        private logger: Logger,
    ) {}

    public async getLyricsAsync(track: TrackModel): Promise<LyricsModel> {
        let lyrics: Lyrics = Lyrics.empty();

        if (StringUtils.isNullOrWhiteSpace(track.rawFirstArtist) || StringUtils.isNullOrWhiteSpace(track.rawTitle)) {
            return LyricsModel.empty(track);
        }

        try {
            lyrics = await this.lrcLibApi.getLyricsAsync(
                track.rawFirstArtist,
                track.rawTitle,
                track.rawAlbumTitle,
                track.durationInMilliseconds / 1000,
            );
        } catch (e) {
            this.logger.error(e, 'Could not get lyrics from LRCLIB', 'OnlineLyricsGetter', 'getLyricsAsync');
        }

        if (!StringUtils.isNullOrWhiteSpace(lyrics.text)) {
            if (lyrics.isSynced) {
                this.trySaveLrcFile(track.path, lyrics.text);
                const parsedLyrics = this.lrcLyricsGetter.parseLrcLines(
                    track,
                    lyrics.text.replace(/^\uFEFF/, '').split(/\r?\n/),
                    lyrics.sourceName,
                    LyricsSourceType.online,
                );

                if (!StringUtils.isNullOrWhiteSpace(parsedLyrics.plainText)) {
                    return parsedLyrics;
                }
            }

            return this.lrcLyricsGetter.parseText(track, lyrics.text, lyrics.sourceName, LyricsSourceType.online);
        }

        try {
            lyrics = await this.azLyricsApi.getLyricsAsync(track.rawFirstArtist, track.rawTitle);
        } catch (e) {
            this.logger.error(e, 'Could not get lyrics from AZLyrics', 'OnlineLyricsGetter', 'getLyricsAsync');
        }

        if (StringUtils.isNullOrWhiteSpace(lyrics.text)) {
            try {
                lyrics = await this.chartLyricsApi.getLyricsAsync(track.rawFirstArtist, track.rawTitle);
            } catch (e) {
                this.logger.error(e, 'Could not get lyrics from ChartLyrics', 'OnlineLyricsGetter', 'getLyricsAsync');
            }
        }

        if (StringUtils.isNullOrWhiteSpace(lyrics.text)) {
            return LyricsModel.empty(track);
        }

        return this.lrcLyricsGetter.parseText(track, lyrics.text, lyrics.sourceName, LyricsSourceType.online);
    }

    private trySaveLrcFile(trackPath: string, lrcContent: string): void {
        if (StringUtils.isNullOrWhiteSpace(trackPath)) {
            return;
        }

        try {
            const basePath = this.fileAccess.getPathWithoutExtension(trackPath);
            if (
                StringUtils.isNullOrWhiteSpace(basePath) ||
                this.fileAccess.pathExists(`${basePath}.lrc`) ||
                this.fileAccess.pathExists(`${basePath}.Lrc`) ||
                this.fileAccess.pathExists(`${basePath}.LRC`)
            ) {
                return;
            }

            this.fileAccess.writeToFile(`${basePath}.lrc`, lrcContent);
        } catch (e) {
            this.logger.error(e, 'Could not save .lrc file next to track', 'OnlineLyricsGetter', 'trySaveLrcFile');
        }
    }
}
