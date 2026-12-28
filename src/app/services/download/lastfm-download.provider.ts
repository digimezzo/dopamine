import { Injectable } from '@angular/core';
import { LastfmAlbum } from '../../common/api/lastfm/lastfm-album';
import { LastfmApi } from '../../common/api/lastfm/lastfm.api';
import { LastfmArtist } from '../../common/api/lastfm/lastfm-artist';
import { SettingsBase } from '../../common/settings/settings.base';
import { StringUtils } from '../../common/utils/string-utils';
import { DownloadProvider } from './download-provider';
import { OnlineArtist } from './online-artist';

@Injectable()
export class LastfmDownloadProvider implements DownloadProvider {
    public readonly id: string = 'lastfm';

    public constructor(
        private lastfmApi: LastfmApi,
        private settings: SettingsBase,
    ) {}

    public isAvailable(): boolean {
        return !StringUtils.isNullOrWhiteSpace(this.settings.lastFmApiKey);
    }

    public async getArtistAsync(artistName: string, correctName: boolean, languageCode: string): Promise<OnlineArtist | undefined> {
        const lastfmArtist: LastfmArtist | undefined = await this.lastfmApi.getArtistInfoAsync(artistName, correctName, languageCode);

        if (lastfmArtist == undefined || StringUtils.isNullOrWhiteSpace(lastfmArtist.name)) {
            return undefined;
        }

        return {
            name: lastfmArtist.name,
            url: lastfmArtist.url ?? '',
            musicBrainzId: lastfmArtist.musicBrainzId ?? '',
            biography: lastfmArtist.biography?.content ?? '',
            similarArtists: (lastfmArtist.similarArtists ?? []).map((x) => ({ name: x.name })),
        };
    }

    public async getAlbumArtworkUrlAsync(artistName: string, albumTitle: string): Promise<string> {
        const lastfmAlbum: LastfmAlbum | undefined = await this.lastfmApi.getAlbumInfoAsync(artistName, albumTitle, false, 'EN');

        return lastfmAlbum?.largestImage() ?? '';
    }
}
