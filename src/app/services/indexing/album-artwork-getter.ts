import { Injectable } from '@angular/core';
import { IFileMetadata } from '../../common/metadata/i-file-metadata';
import { SettingsBase } from '../../common/settings/settings.base';
import { EmbeddedAlbumArtworkGetter } from './embedded-album-artwork-getter';
import { ExternalAlbumArtworkGetter } from './external-album-artwork-getter';
import { OnlineAlbumArtworkGetter } from './online-album-artwork-getter';

export interface AlbumArtworkLookupTimings {
    embeddedMilliseconds: number;
    externalMilliseconds: number;
    onlineMilliseconds: number;
    embeddedFound: number;
    externalAttempts: number;
    externalFound: number;
    onlineAttempts: number;
    onlineFound: number;
}

@Injectable()
export class AlbumArtworkGetter {
    public constructor(
        private embeddedAlbumArtworkGetter: EmbeddedAlbumArtworkGetter,
        private externalAlbumArtworkGetter: ExternalAlbumArtworkGetter,
        private onlineAlbumArtworkGetter: OnlineAlbumArtworkGetter,
        private settings: SettingsBase,
    ) {}

    public async getAlbumArtworkAsync(
        fileMetadata: IFileMetadata,
        getOnlineArtwork: boolean,
        timings?: AlbumArtworkLookupTimings,
    ): Promise<Buffer | undefined> {
        let started = performance.now();
        let embeddedArtwork: Buffer | undefined;
        try {
            embeddedArtwork = this.embeddedAlbumArtworkGetter.getEmbeddedArtwork(fileMetadata);
        } finally {
            if (timings) timings.embeddedMilliseconds += performance.now() - started;
        }

        if (embeddedArtwork != undefined) {
            if (timings) timings.embeddedFound++;
            return embeddedArtwork;
        }

        if (timings) timings.externalAttempts++;
        started = performance.now();
        let externalArtwork: Buffer | undefined;
        try {
            externalArtwork = await this.externalAlbumArtworkGetter.getExternalArtworkAsync(fileMetadata);
        } finally {
            if (timings) timings.externalMilliseconds += performance.now() - started;
        }

        if (externalArtwork != undefined) {
            if (timings) timings.externalFound++;
            return externalArtwork;
        }

        if (getOnlineArtwork && this.settings.downloadMissingAlbumCovers) {
            if (timings) timings.onlineAttempts++;
            started = performance.now();
            let onlineArtwork: Buffer | undefined;
            try {
                onlineArtwork = await this.onlineAlbumArtworkGetter.getOnlineArtworkAsync(fileMetadata);
            } finally {
                if (timings) timings.onlineMilliseconds += performance.now() - started;
            }

            if (onlineArtwork != undefined) {
                if (timings) timings.onlineFound++;
                return onlineArtwork;
            }
        }

        return undefined;
    }

    public async getEmbeddedAlbumArtworkOnlyAsync(fileMetadata: IFileMetadata): Promise<Buffer | undefined> {
        const embeddedArtwork: Buffer | undefined = this.embeddedAlbumArtworkGetter.getEmbeddedArtwork(fileMetadata);

        if (embeddedArtwork != undefined) {
            return embeddedArtwork;
        }

        return undefined;
    }
}
