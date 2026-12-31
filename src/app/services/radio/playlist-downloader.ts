import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class PlaylistDownloader {
    private readonly timeoutInMilliseconds: number = 10000;
    private readonly maximumSizeInBytes: number = 64 * 1024;

    public async downloadAsync(url: string): Promise<string> {
        const abortController: AbortController = new AbortController();
        const timeout = setTimeout(() => abortController.abort(), this.timeoutInMilliseconds);

        try {
            const response: Response = await fetch(url, { signal: abortController.signal });

            if (!response.ok || !response.body) {
                throw new Error(`Could not download playlist '${url}'. Status: ${response.status}`);
            }

            return await this.readTextAsync(response.body);
        } finally {
            clearTimeout(timeout);
            // Closes the connection if the server is still sending, for example when the URL is an endless stream.
            abortController.abort();
        }
    }

    private async readTextAsync(body: ReadableStream<Uint8Array>): Promise<string> {
        const reader = body.getReader();
        const decoder: TextDecoder = new TextDecoder();
        let text: string = '';
        let size: number = 0;

        for (let result = await reader.read(); !result.done; result = await reader.read()) {
            size += result.value.length;

            if (size > this.maximumSizeInBytes) {
                throw new Error('Playlist is too large');
            }

            text += decoder.decode(result.value, { stream: true });
        }

        return text + decoder.decode();
    }
}
