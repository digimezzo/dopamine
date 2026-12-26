import { Injectable } from '@angular/core';
import { ImageProcessor } from '../../common/image-processor';
import { Logger } from '../../common/logger';
import { IFileMetadata } from '../../common/metadata/i-file-metadata';
import { StringUtils } from '../../common/utils/string-utils';
import { DownloadServiceBase } from '../download/download.service.base';

@Injectable()
export class OnlineAlbumArtworkGetter {
    public constructor(
        private imageProcessor: ImageProcessor,
        private downloadService: DownloadServiceBase,
        private logger: Logger,
    ) {}

    public async getOnlineArtworkAsync(
        fileMetadata: IFileMetadata | undefined,
        isCancelled: () => boolean = () => false,
    ): Promise<Buffer | undefined> {
        if (fileMetadata == undefined) {
            return undefined;
        }

        let title: string = '';
        const artists: string[] = [];

        // Title
        if (!StringUtils.isNullOrWhiteSpace(fileMetadata.album)) {
            title = fileMetadata.album;
        } else if (!StringUtils.isNullOrWhiteSpace(fileMetadata.title)) {
            title = fileMetadata.title;
        }

        // Artist
        if (fileMetadata.albumArtists != undefined && fileMetadata.albumArtists.length > 0) {
            const nonWhiteSpaceAlbumArtists: string[] = fileMetadata.albumArtists.filter((x) => !StringUtils.isNullOrWhiteSpace(x));
            artists.push(...nonWhiteSpaceAlbumArtists);
        }

        if (fileMetadata.artists != undefined && fileMetadata.artists.length > 0) {
            const nonWhiteSpaceTrackArtists: string[] = fileMetadata.artists.filter((x) => !StringUtils.isNullOrWhiteSpace(x));
            artists.push(...nonWhiteSpaceTrackArtists);
        }

        if (StringUtils.isNullOrWhiteSpace(title) || artists.length === 0) {
            return undefined;
        }

        for (const artist of artists) {
            if (isCancelled()) return undefined;
            let artworkUrl: string = '';

            try {
                artworkUrl = await this.downloadService.getAlbumArtworkUrlAsync(artist, title);
            } catch (e: unknown) {
                this.logger.error(
                    e,
                    `Could not get album artwork URL for artist='${artist}' and title='${title}'`,
                    'OnlineAlbumArtworkGetter',
                    'getOnlineArtworkAsync',
                );
            }

            if (isCancelled()) return undefined;
            if (!StringUtils.isNullOrWhiteSpace(artworkUrl)) {
                let artworkData: Buffer;

                try {
                    artworkData = await this.imageProcessor.convertOnlineImageToBufferAsync(artworkUrl);

                    this.logger.info(
                        `Downloaded online artwork for artist='${artist}' and title='${title}'`,
                        'OnlineAlbumArtworkGetter',
                        'getOnlineArtworkAsync',
                    );

                    return artworkData;
                } catch (e: unknown) {
                    this.logger.error(
                        e,
                        `Could not convert file '${artworkUrl}' to data`,
                        'OnlineAlbumArtworkGetter',
                        'getOnlineArtworkAsync',
                    );
                }
            }
        }

        return undefined;
    }
}
