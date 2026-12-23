import { LyricsModel } from '../../../../../services/lyrics/lyrics-model';

export class RichLyricsCalculator {
    private currentLyricIndex: number = -1;
    private widthPercent: number = 0;

    public get currentIndex(): number {
        return this.currentLyricIndex;
    }

    public get percentage(): number {
        return this.widthPercent;
    }

    public reset(): void {
        this.currentLyricIndex = -1;
        this.widthPercent = 0;
    }

    public updateCurrentLyric(lyrics: LyricsModel, currentTimeSeconds: number): void {
        if (lyrics.textLines == undefined || lyrics.startTimeStamps == undefined || lyrics.startTimeStamps.length === 0) {
            this.currentLyricIndex = -1;
            return;
        }

        // Small 0.05s buffer to prevent playback jitter/rounding issues right at timestamp boundaries
        const effectiveTime = currentTimeSeconds + 0.05;

        if (effectiveTime < lyrics.startTimeStamps[0]) {
            this.currentLyricIndex = -1;
            return;
        }

        let targetIndex = -1;

        for (let i = 0; i < lyrics.startTimeStamps.length; i++) {
            if (lyrics.startTimeStamps[i] <= effectiveTime) {
                targetIndex = i;
            } else {
                break;
            }
        }

        if (targetIndex >= lyrics.textLines.length) {
            targetIndex = lyrics.textLines.length - 1;
        }

        this.currentLyricIndex = targetIndex;
    }

    public calculatePercentage(lyrics: LyricsModel, currentTimeSeconds: number): void {
        if (this.currentLyricIndex < 0 || lyrics.startTimeStamps == undefined || lyrics.endTimeStamps == undefined) {
            this.widthPercent = 0;
            return;
        }

        if (lyrics.endTimeStamps.length === 0 || this.currentLyricIndex >= lyrics.endTimeStamps.length) {
            this.widthPercent = 0;
            return;
        }

        const start = lyrics.startTimeStamps[this.currentLyricIndex];
        const end = lyrics.endTimeStamps[this.currentLyricIndex];
        const gap = end - start;

        if (gap <= 0) {
            this.widthPercent = 0;
            return;
        }

        const elapsed = currentTimeSeconds - start;
        const percent = (elapsed / gap) * 100;
        this.widthPercent = Math.min(Math.max(percent, 0), 100);
    }

    public getCurrentText(lyrics: LyricsModel): string {
        if (this.currentLyricIndex < 0 || lyrics.textLines == undefined || lyrics.textLines.length === 0) {
            return '';
        }

        return lyrics.textLines[this.currentLyricIndex] ?? '';
    }

    public getPreviousLines(lyrics: LyricsModel, count: number): string {
        if (this.currentLyricIndex < 0 || lyrics.textLines == undefined) {
            return '';
        }

        const back = Math.min(count, this.currentLyricIndex);

        if (back < 1) {
            return '';
        }

        let result = '';

        for (let i = back; i >= 1; i--) {
            result += lyrics.textLines[this.currentLyricIndex - i] + '\n';
        }

        return result;
    }

    public getNextLines(lyrics: LyricsModel, count: number): string {
        if (lyrics.textLines == undefined) {
            return '';
        }

        if (this.currentLyricIndex < 0) {
            const forward = Math.min(count, lyrics.textLines.length);
            let result = '';

            for (let i = 0; i < forward; i++) {
                result += lyrics.textLines[i] + '\n';
            }

            return result;
        }

        const remaining = lyrics.textLines.length - 1 - this.currentLyricIndex;
        const forward = Math.min(count, remaining);

        if (forward < 1) {
            return '';
        }

        let result = '';

        for (let i = 1; i <= forward; i++) {
            result += lyrics.textLines[this.currentLyricIndex + i] + '\n';
        }

        return result;
    }
}
