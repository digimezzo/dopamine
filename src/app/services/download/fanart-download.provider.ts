import { Injectable } from '@angular/core';
import { FanartApi } from '../../common/api/fanart/fanart.api';
import { DownloadProvider } from './download-provider';

@Injectable()
export class FanartDownloadProvider implements DownloadProvider {
    public readonly id: string = 'fanart';

    public constructor(private fanartApi: FanartApi) {}

    public isAvailable(): boolean {
        return true;
    }

    // Fanart can only be searched by MusicBrainz ID
    public async getArtistImageUrlsAsync(artistName: string, musicBrainzId: string): Promise<string[]> {
        return await this.fanartApi.getAllArtistThumbnailsAsync(musicBrainzId);
    }
}
