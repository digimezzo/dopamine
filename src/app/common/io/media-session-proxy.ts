import { Injectable } from '@angular/core';
import log from 'electron-log';
import { WAV_HEADER_SIZE, writeWavHeader } from '../../services/playback/alac/alac-to-wav';

@Injectable({providedIn: 'root'})
export class MediaSessionProxy {
    private silentAudio: HTMLAudioElement | undefined;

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
                    src: artwork,
                },
            ],
        });
    }

    public clearMetadata(): void {
        window.navigator.mediaSession.metadata = null;
    }

    public setPlaybackState(state: MediaSessionPlaybackState): void {
        window.navigator.mediaSession.playbackState = state;
    }

    public setPositionState(state?: MediaPositionState): void {
        if (typeof window.navigator.mediaSession.setPositionState === 'function') {
            window.navigator.mediaSession.setPositionState(state);
        }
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
