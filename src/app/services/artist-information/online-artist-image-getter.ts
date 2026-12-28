import { Injectable } from '@angular/core';
import { DownloadServiceBase } from '../download/download.service.base';
import { StringUtils } from '../../common/utils/string-utils';
import { ImageProcessor } from '../../common/image-processor';
import { Constants } from '../../common/application/constants';

@Injectable()
export class OnlineArtistImageGetter {
    public constructor(
        private imageProcessor: ImageProcessor,
        private downloadService: DownloadServiceBase,
    ) {}

    public async getArtistImageAsync(artistName: string, musicBrainzId: string): Promise<string> {
        // Last.fm was so nice to break their artist image API. So we need to get images from elsewhere.
        const imageUrls: string[] = await this.downloadService.getArtistImageUrlsAsync(artistName, musicBrainzId);

        return imageUrls[0] ?? '';
    }

    public async getResizedArtistImageAsync(artistName: string, musicBrainzId: string, maximumSize: number): Promise<string> {
        const artistImageUrl: string = await this.getArtistImageAsync(artistName, musicBrainzId);

        if (StringUtils.isNullOrWhiteSpace(artistImageUrl)) {
            return '';
        }

        return await this.resizeArtistImageAsync(artistImageUrl, maximumSize);
    }

    private async resizeArtistImageAsync(artistImageUrl: string, maximumSize: number): Promise<string> {
        const artistImageAsBuffer: Buffer = await this.imageProcessor.convertOnlineImageToBufferAsync(artistImageUrl);
        const resizedArtistImageAsBuffer: Buffer = await this.imageProcessor.toResizedJpegBufferAsync(
            artistImageAsBuffer,
            maximumSize,
            maximumSize,
            Constants.cachedArtworkJpegQuality,
        );

        return this.imageProcessor.convertBufferToImageUrl(resizedArtistImageAsBuffer);
    }
}
