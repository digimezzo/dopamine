import { Injectable } from '@angular/core';
import { TrackModel } from '../track/track-model';
import { ILyricsGetter } from './i-lyrics-getter';
import { IFileMetadata } from '../../common/metadata/i-file-metadata';
import { LyricsModel } from './lyrics-model';
import { LyricsSourceType } from '../../common/api/lyrics/lyrics-source-type';
import { FileMetadataFactoryBase } from '../../common/metadata/file-metadata.factory.base';
import { StringUtils } from '../../common/utils/string-utils';
import { LrcLyricsGetter } from './lrc-lyrics-getter';

@Injectable()
export class EmbeddedLyricsGetter implements ILyricsGetter {
    public constructor(
        private fileMetadataFactory: FileMetadataFactoryBase,
        private lrcLyricsGetter: LrcLyricsGetter,
    ) {}

    public async getLyricsAsync(track: TrackModel): Promise<LyricsModel> {
        const fileMetadata: IFileMetadata = await this.fileMetadataFactory.createAsync(track.path, { duration: false, skipCovers: true });

        if (StringUtils.isNullOrWhiteSpace(fileMetadata.lyrics)) {
            return LyricsModel.empty(track);
        }

        // Some tags use carriage returns (\r or \r\n) as line breaks. CSS 'white-space: pre-line' only breaks on '\n',
        // so normalize all line endings to '\n' to ensure the lyrics are displayed across multiple lines.
        const normalizedLyrics: string = fileMetadata.lyrics.replace(/\r\n?/g, '\n');

        const timedLyrics: LyricsModel = this.lrcLyricsGetter.parseLrcLines(
            track,
            normalizedLyrics.split('\n'),
            '',
            LyricsSourceType.embedded,
        );

        if (timedLyrics.textLines != undefined && timedLyrics.textLines.length > 0) {
            return timedLyrics;
        }

        return LyricsModel.plain(track, '', LyricsSourceType.embedded, normalizedLyrics);
    }
}
