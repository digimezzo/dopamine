import { Injectable } from '@angular/core';
import log from 'electron-log';
import * as fs from 'fs-extra';
import { Constants } from '../application/constants';
import { WAV_HEADER_SIZE, writeWavHeader } from '../../services/playback/alac/alac-to-wav';

@Injectable({providedIn: 'root'})
export class MediaSessionProxy {
    private silentAudio: HTMLAudioElement | undefined;
    private artworkUrl: string = '';

    public setActionHandler(action: MediaSessionAction, handler: MediaSessionActionHandler): void {
        window.navigator.mediaSession.setActionHandler(action, handler);
    }

    public clearActionHandler(action: MediaSessionAction): void {
        window.navigator.mediaSession.setActionHandler(action, () => undefined);
    }

    // The OS only sends media keys to apps which have playing or paused audio, so this starts and pauses silent audio.
    public async keepAliveAsync(): Promise<void> {
        this.silentAudio ??= this.createSilentAudio();

        try {
            await this.silentAudio.play();
            this.silentAudio.pause();
        } catch (e: unknown) {
            log.error('[MediaSessionProxy] [keepAliveAsync] Could not play silent audio.', e);
        }
    }

    public setMetadata(title: string, artist: string, album: string, artwork: string): void {
        window.navigator.mediaSession.metadata = new MediaMetadata({
            title: title,
            artist: artist,
            album: album,
            artwork: [
                {
                    src: this.createArtworkUrl(artwork),
                },
            ],
        });
    }

    public clearMetadata(): void {
        this.setMetadata('', '', '', Constants.emptyImage);
    }

    public setPlaybackState(state: MediaSessionPlaybackState): void {
        window.navigator.mediaSession.playbackState = state;
    }

    public setPositionState(state?: MediaPositionState): void {
        if (typeof window.navigator.mediaSession.setPositionState === 'function') {
            window.navigator.mediaSession.setPositionState(state);
        }
    }

    // Chromium ignores artwork which is missing, smaller than 71x71, in a file, or in a data URL of more than 2 MB. The OS then
    // keeps showing the previous cover. So this always creates a large enough image in a blob.
    private createArtworkUrl(artwork: string): string {
        URL.revokeObjectURL(this.artworkUrl);
        this.artworkUrl = URL.createObjectURL(artwork === Constants.emptyImage ? this.createLogo() : this.createCover(artwork));

        return this.artworkUrl;
    }

    private createCover(artwork: string): Blob {
        const filePrefix: string = 'file:///';
        const image: Buffer = artwork.startsWith(filePrefix)
            ? fs.readFileSync(artwork.replace(filePrefix, ''))
            : Buffer.from(artwork.split(',')[1], 'base64');

        // A JPEG of 71x71 is always smaller than this. A drawing also works for larger covers, but is less sharp.
        if (image.length > 10_000) {
            return new Blob([image as BlobPart], { type: 'image/jpeg' });
        }

        return this.createDrawing(`<image width="512" height="512" href="data:image/jpeg;base64,${image.toString('base64')}"/>`);
    }

    // The same logo as the app shows for a track without cover
    private createLogo(): Blob {
        const style: CSSStyleDeclaration = document.documentElement.style;

        return this.createDrawing(`<svg viewBox="-85 -85 426 426">
            <linearGradient id="g" gradientUnits="userSpaceOnUse" x1="24" y1="0" x2="232" y2="256">
                <stop offset="30%" stop-color="${style.getPropertyValue('--theme-primary-color')}"/>
                <stop offset="100%" stop-color="${style.getPropertyValue('--theme-secondary-color')}"/>
            </linearGradient>
            <rect x="-85" y="-85" width="426" height="426" fill="${style.getPropertyValue('--theme-album-cover-background')}"/>
            <path d="M220.5 0V151.6" stroke="url(#g)" stroke-width="23.5"/>
            <circle cx="128" cy="151.6" r="92.5" fill="none" stroke="url(#g)" stroke-width="23.5"/>
            <circle cx="128" cy="151.6" r="16.7" fill="url(#g)"/>
        </svg>`);
    }

    private createDrawing(content: string): Blob {
        return new Blob([`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">${content}</svg>`], { type: 'image/svg+xml' });
    }

    private createSilentAudio(): HTMLAudioElement {
        // Chromium ignores media keys for audio of 5 seconds or less
        const sampleRate: number = 8000;
        const dataSize: number = 10 * sampleRate * 2;
        const wav: Uint8Array = new Uint8Array(WAV_HEADER_SIZE + dataSize);
        writeWavHeader(wav, dataSize, 1, sampleRate, 2);

        return new Audio(URL.createObjectURL(new Blob([wav as BlobPart], { type: 'audio/wav' })));
    }
}
