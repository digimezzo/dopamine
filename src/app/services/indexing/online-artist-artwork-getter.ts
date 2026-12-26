import { Injectable } from '@angular/core';
import { StringUtils } from '../../common/utils/string-utils';
import { Logger } from '../../common/logger';
import { ImageProcessor } from '../../common/image-processor';
import { DownloadServiceBase } from '../download/download.service.base';
import { Constants } from '../../common/application/constants';
import { MusicBrainzApi } from '../../common/api/musicbrainz/musicbrainz.api';
import { ArrayUtils } from '../../common/utils/array-utils';
import { FanartApi } from '../../common/api/fanart/fanart.api';

@Injectable()
export class OnlineArtistArtworkGetter {
    public constructor(
        private fanartApi: FanartApi,
        private imageProcessor: ImageProcessor,
        private downloadService: DownloadServiceBase,
        private musicBrainzApi: MusicBrainzApi,
        private logger: Logger,
    ) {}

    public async getOnlineArtworkAsync(artistName: string): Promise<Buffer | undefined> {
        try {
            const artistImageUrls: string[] | undefined = await this.getAllOnlineArtworkUrlsAsync(artistName);
            if (artistImageUrls !== undefined) {
                const firstImageUrl = artistImageUrls[0];
                if (StringUtils.isNullOrWhiteSpace(firstImageUrl)) {
                    return Constants.emptyImageBuffer;
                } else {
                    return await this.downloadImageAsync(artistName, firstImageUrl);
                }
            }
        } catch (error) {
            this.logger.error(
                error,
                `Could not get artist image for '${artistName}'`,
                'OnlineArtistArtworkGetter',
                'getOnlineArtworkAsync',
            );
        }
    }

    public async getAllOnlineArtworkUrlsAsync(artistName: string): Promise<string[] | undefined> {
        try {
            let artistImageUrls: string[];
            const providerMusicBrainzId: string = await this.getProviderMusicBrainzIdAsync(artistName);
            artistImageUrls = await this.getAllImageUrlsByMusicBrainzIdAsync(artistName, providerMusicBrainzId);
            if (!ArrayUtils.isNullOrEmpty(artistImageUrls)) {
                return artistImageUrls;
            }

            // fallback to MusicBrainz API
            let musicBrainzId: string = '';
            try {
                musicBrainzId = await this.musicBrainzApi.getMusicBrainzIdAsync(artistName);
            } catch (error: unknown) {
                this.logger.warn(
                    `Could not get MusicBrainz ID for '${artistName}': ${String(error)}`,
                    'OnlineArtistArtworkGetter',
                    'getAllOnlineArtworkUrlsAsync',
                );
            }
            artistImageUrls = await this.getAllImageUrlsByMusicBrainzIdAsync(artistName, musicBrainzId);
            if (!ArrayUtils.isNullOrEmpty(artistImageUrls)) {
                return artistImageUrls;
            }

            this.logger.info(
                `Could not find online artwork for '${artistName}'`,
                'OnlineArtistArtworkGetter',
                'getAllOnlineArtworkUrlsAsync',
            );
            return [];
        } catch (error) {
            this.logger.error(
                error,
                `Could not get artist images for '${artistName}'`,
                'OnlineArtistArtworkGetter',
                'getAllOnlineArtworkUrlsAsync',
            );
        }
    }

    private async getProviderMusicBrainzIdAsync(artistName: string): Promise<string> {
        try {
            return await this.downloadService.getArtistMusicBrainzIdAsync(artistName);
        } catch (error: unknown) {
            this.logger.error(error, `Could not get artist info for '${artistName}'`, 'OnlineArtistArtworkGetter', 'getProviderMusicBrainzIdAsync');
            throw error;
        }
    }

    private async getAllImageUrlsByMusicBrainzIdAsync(artistName: string, musicBrainzId: string): Promise<string[]> {
        if (!StringUtils.isNullOrWhiteSpace(musicBrainzId)) {
            try {
                return await this.fanartApi.getAllArtistThumbnailsAsync(musicBrainzId);
            } catch (error: unknown) {
                this.logger.warn(
                    `Could not get artist image URL from Fanart for '${artistName}': ${String(error)}`,
                    'OnlineArtistArtworkGetter',
                    'getAllImageUrlsByMusicBrainzIdAsync',
                );
                return [];
            }
        }

        return [];
    }

    private async downloadImageAsync(artistName: string, imageUrl: string): Promise<Buffer | undefined> {
        try {
            const artworkData: Buffer = await this.imageProcessor.convertOnlineImageToBufferAsync(imageUrl);
            this.logger.info(`Downloaded online artwork for '${artistName}'`, 'ArtistArtworkGetter', 'downloadImageAsync');
            return artworkData;
        } catch (error: unknown) {
            this.logger.error(error, `Could not convert file '${imageUrl}' to data`, 'OnlineArtistArtworkGetter', 'downloadImageAsync');
            throw error;
        }
    }
}
