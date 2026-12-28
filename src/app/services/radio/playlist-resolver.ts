import { Injectable } from '@angular/core';
import { PlaylistDownloader } from './playlist-downloader';

@Injectable({ providedIn: 'root' })
export class PlaylistResolver {
    public constructor(private playlistDownloader: PlaylistDownloader) {}

    /**
     * Turns a station URL into the stream URLs to try, in order.
     * URLs which don't point to a .pls or .m3u file are considered to be streams.
     */
    public async resolveStreamUrlsAsync(url: string): Promise<string[]> {
        const sourceUrl: URL | undefined = this.parseHttpUrl(url.trim());

        if (!sourceUrl) {
            throw new Error(`'${url}' is not a valid http(s) URL`);
        }

        const path: string = sourceUrl.pathname.toLowerCase();

        if (!path.endsWith('.pls') && !path.endsWith('.m3u')) {
            return [sourceUrl.href];
        }

        const content: string = await this.playlistDownloader.downloadAsync(sourceUrl.href);
        const lines: string[] = content.split(/\r\n|\r|\n/).map((line) => line.trim());

        // An HLS playlist lists segments, not stations, so it has to be played as a whole.
        if (lines.some((line) => line.startsWith('#EXT-X-'))) {
            return [sourceUrl.href];
        }

        const entries: string[] = path.endsWith('.pls') ? this.getPlsEntries(lines) : this.getM3uEntries(lines);
        const streamUrls: string[] = entries
            .map((entry) => this.parseHttpUrl(entry, sourceUrl)?.href)
            .filter((streamUrl): streamUrl is string => streamUrl !== undefined);

        if (streamUrls.length === 0) {
            throw new Error(`No streams found in playlist '${url}'`);
        }

        return [...new Set(streamUrls)];
    }

    private getPlsEntries(lines: string[]): string[] {
        return lines.map((line) => /^file\d+\s*=\s*(.+)$/i.exec(line)?.[1]).filter((entry): entry is string => entry !== undefined);
    }

    private getM3uEntries(lines: string[]): string[] {
        return lines.filter((line) => line !== '' && !line.startsWith('#') && !line.startsWith('<'));
    }

    private parseHttpUrl(url: string, baseUrl?: URL): URL | undefined {
        try {
            const parsedUrl: URL = new URL(url, baseUrl);

            return parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:' ? parsedUrl : undefined;
        } catch {
            return undefined;
        }
    }
}
