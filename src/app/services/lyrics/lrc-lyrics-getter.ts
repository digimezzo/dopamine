import { Injectable } from '@angular/core';
import { TrackModel } from '../track/track-model';
import { ILyricsGetter } from './i-lyrics-getter';
import { LyricsModel } from './lyrics-model';
import { LyricsSourceType } from '../../common/api/lyrics/lyrics-source-type';
import { StringUtils } from '../../common/utils/string-utils';
import { FileAccessBase } from '../../common/io/file-access.base';

@Injectable()
export class LrcLyricsGetter implements ILyricsGetter {
    public constructor(private fileAccess: FileAccessBase) {}

    private static readonly timestampRegex: RegExp = /\[(\d{1,3}):(\d{2})(?:[.:](\d{2,3}))?\]/g;
    private static readonly timedLineRegex: RegExp = /^\[\d{1,3}:\d{2}(?:[.:]\d{2,3})?\]/;
    private static readonly metadataLineRegex: RegExp = /^\[[a-z#]+:.*\]$/i;

    public async getLyricsAsync(track: TrackModel): Promise<LyricsModel> {
        const lrcFilePath: string = this.getLrcFilePath(track);

        if (StringUtils.isNullOrWhiteSpace(lrcFilePath)) {
            return LyricsModel.empty(track);
        }

        const lines: string[] = await this.fileAccess.readLinesAsync(lrcFilePath);
        return this.parseLrcLines(track, lines, '', LyricsSourceType.lrc);
    }

    // For lyrics that are not an .lrc file (embedded or online), which can be either plain or timed.
    public parseText(track: TrackModel, text: string, sourceName: string, sourceType: LyricsSourceType): LyricsModel {
        const lines: string[] = text.replace(/^\uFEFF/, '').split(/\r\n?|\n/);
        const contentLines: string[] = lines
            .map((line) => line.trim())
            .filter((line) => line.length > 0 && !LrcLyricsGetter.metadataLineRegex.test(line));

        // Only treat the text as timed if every line has a timestamp, so that no lines get lost.
        if (contentLines.length > 0 && contentLines.every((line) => LrcLyricsGetter.timedLineRegex.test(line))) {
            const timedLyrics: LyricsModel = this.parseLrcLines(track, lines, sourceName, sourceType);

            if (!StringUtils.isNullOrWhiteSpace(timedLyrics.plainText)) {
                return timedLyrics;
            }
        }

        return LyricsModel.plain(track, sourceName, sourceType, text);
    }

    public parseLrcLines(
        track: TrackModel,
        lines: string[],
        sourceName: string = '',
        sourceType: LyricsSourceType = LyricsSourceType.lrc,
    ): LyricsModel {
        let lyricsText: string = '';
        const timedEntries: Array<{ text: string; timestamp: number }> = [];
        const seenEntries: Set<string> = new Set<string>();

        for (const rawLine of lines) {
            const line: string = rawLine.replace(/^\uFEFF/, '');
            const timestamps: number[] = this.parseTimestamps(line);

            if (timestamps.length === 0) {
                continue;
            }

            const textContent: string = line.replace(LrcLyricsGetter.timestampRegex, '');
            const trimmedText: string = textContent.trim();
            let addedUniqueEntry: boolean = false;

            for (const ts of timestamps) {
                const entryKey: string = `${ts}\0${trimmedText}`;

                if (!seenEntries.has(entryKey)) {
                    seenEntries.add(entryKey);
                    timedEntries.push({ text: textContent, timestamp: ts });
                    addedUniqueEntry = true;
                }
            }

            if (addedUniqueEntry && !StringUtils.isNullOrWhiteSpace(textContent)) {
                if (lyricsText.length > 0) {
                    lyricsText += '\n';
                }

                lyricsText += textContent;
            }
        }

        if (StringUtils.isNullOrWhiteSpace(lyricsText)) {
            return LyricsModel.empty(track);
        }

        timedEntries.sort((a, b) => a.timestamp - b.timestamp);
        const lyricLines: string[] = timedEntries.map((entry) => entry.text);
        const timeStamps: number[] = timedEntries.map((entry) => entry.timestamp);

        return LyricsModel.timed(track, sourceName, sourceType, lyricsText, lyricLines, timeStamps);
    }

    private parseTimestamps(line: string): number[] {
        const timestamps: number[] = [];
        let match: RegExpExecArray | null;

        LrcLyricsGetter.timestampRegex.lastIndex = 0;

        while ((match = LrcLyricsGetter.timestampRegex.exec(line)) !== null) {
            const minutes: number = parseInt(match[1], 10);
            const seconds: number = parseInt(match[2], 10);
            const fraction: string = match[3] ?? '0';
            const fractionalSeconds: number = parseInt(fraction, 10) / Math.pow(10, fraction.length);

            timestamps.push(minutes * 60 + seconds + fractionalSeconds);
        }

        return timestamps;
    }

    private getLrcFilePath(track: TrackModel): string {
        const trackPath: string = this.fileAccess.getDirectoryPath(track.path);
        const trackFileNameWithoutExtension: string = this.fileAccess.getFileNameWithoutExtension(track.path);
        const lrcExtensions: string[] = ['.lrc', '.Lrc', '.LRC']
        const possibleFolders: string[] = [`${trackPath}`, `${trackPath}\\lyrics`, `${trackPath}\\Lyrics`, `${trackPath}\\LYRICS`]

        for (var folder of possibleFolders) {
            for (var ext of lrcExtensions) {
                let possibleLrcFilePath: string = `${folder}\\${trackFileNameWithoutExtension}${ext}`;

                if (this.fileAccess.pathExists(possibleLrcFilePath)) {
                    return possibleLrcFilePath;
                }
            }
        }

        return '';
    }
}
