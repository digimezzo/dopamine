import { Injectable } from '@angular/core';
import { Logger } from '../../common/logger';
import { SettingsBase } from '../../common/settings/settings.base';
import { StringUtils } from '../../common/utils/string-utils';
import { DownloadProvider } from './download-provider';
import { DownloadServiceBase } from './download.service.base';
import { FanartDownloadProvider } from './fanart-download.provider';
import { LastfmDownloadProvider } from './lastfm-download.provider';
import { OnlineArtist } from './online-artist';

type ProviderWith<M extends keyof DownloadProvider> = DownloadProvider & Required<Pick<DownloadProvider, M>>;

@Injectable()
export class DownloadService implements DownloadServiceBase {
    // Providers are asked in this order. Later ones serve as backup for earlier ones.
    private providers: DownloadProvider[];

    public constructor(
        lastfmDownloadProvider: LastfmDownloadProvider,
        fanartDownloadProvider: FanartDownloadProvider,
        private settings: SettingsBase,
        private logger: Logger,
    ) {
        this.providers = [lastfmDownloadProvider, fanartDownloadProvider];
    }

    public async getArtistAsync(artistName: string, languageCode: string): Promise<OnlineArtist | undefined> {
        if (!this.settings.downloadArtistInformation) {
            return undefined;
        }

        return await this.getFromProvidersAsync(
            'getArtistAsync',
            (provider) => this.getLocalizedArtistAsync(provider, artistName, languageCode),
            (artist) => this.hasBiography(artist),
        );
    }

    public async getArtistMusicBrainzIdAsync(artistName: string): Promise<string> {
        const musicBrainzId: string | undefined = await this.getFromProvidersAsync('getArtistAsync', async (provider) => {
            const artist: OnlineArtist | undefined = await provider.getArtistAsync(artistName, false, 'EN');

            return StringUtils.isNullOrWhiteSpace(artist?.musicBrainzId) ? undefined : artist!.musicBrainzId;
        });

        return musicBrainzId ?? '';
    }

    public async getAlbumArtworkUrlAsync(artistName: string, albumTitle: string): Promise<string> {
        const artworkUrl: string | undefined = await this.getFromProvidersAsync('getAlbumArtworkUrlAsync', async (provider) => {
            const url: string = await provider.getAlbumArtworkUrlAsync(artistName, albumTitle);

            return StringUtils.isNullOrWhiteSpace(url) ? undefined : url;
        });

        return artworkUrl ?? '';
    }

    public async getArtistImageUrlsAsync(artistName: string, musicBrainzId: string): Promise<string[]> {
        const imageUrls: string[] | undefined = await this.getFromProvidersAsync('getArtistImageUrlsAsync', async (provider) => {
            const urls: string[] = await provider.getArtistImageUrlsAsync(artistName, musicBrainzId);

            return urls.length === 0 ? undefined : urls;
        });

        return imageUrls ?? [];
    }

    private async getLocalizedArtistAsync(
        provider: ProviderWith<'getArtistAsync'>,
        artistName: string,
        languageCode: string,
    ): Promise<OnlineArtist | undefined> {
        const artist: OnlineArtist | undefined = await provider.getArtistAsync(artistName, true, languageCode);

        if ((artist != undefined && this.hasBiography(artist)) || languageCode.toUpperCase() === 'EN') {
            return artist;
        }

        // In case there is no localized biography, get the English one.
        return await provider.getArtistAsync(artistName, true, 'EN');
    }

    private hasBiography(artist: OnlineArtist): boolean {
        return !StringUtils.isNullOrWhiteSpace(artist.biography);
    }

    // Returns the first complete result, or else the first partial one.
    // Only throws if there is no result at all and at least one provider failed.
    private async getFromProvidersAsync<T, M extends keyof DownloadProvider>(
        method: M,
        request: (provider: ProviderWith<M>) => Promise<T | undefined>,
        isComplete: (result: T) => boolean = () => true,
    ): Promise<T | undefined> {
        let partialResult: T | undefined;
        let failure: { error: unknown } | undefined;

        const providers = this.providers.filter((x): x is ProviderWith<M> => x[method] != undefined && x.isAvailable());

        for (const provider of providers) {
            try {
                const result: T | undefined = await request(provider);

                if (result != undefined) {
                    if (isComplete(result)) {
                        return result;
                    }

                    partialResult ??= result;
                }
            } catch (error: unknown) {
                failure = { error };
                this.logger.warn(`Download provider '${provider.id}' failed: ${String(error)}`, 'DownloadService', 'getFromProvidersAsync');
            }
        }

        if (partialResult == undefined && failure != undefined) {
            throw failure.error;
        }

        return partialResult;
    }
}
