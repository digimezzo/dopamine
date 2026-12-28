import { Injectable } from '@angular/core';
import { Logger } from '../../common/logger';
import { SettingsBase } from '../../common/settings/settings.base';
import { StringUtils } from '../../common/utils/string-utils';
import { DownloadProvider } from './download-provider';
import { DownloadServiceBase } from './download.service.base';
import { FanartDownloadProvider } from './fanart-download.provider';
import { LastfmDownloadProvider } from './lastfm-download.provider';
import { OnlineArtist, OnlineSimilarArtist } from './online-artist';
import { WikipediaDownloadProvider } from './wikipedia-download.provider';

type ProviderWith<M extends keyof DownloadProvider> = DownloadProvider & Required<Pick<DownloadProvider, M>>;

@Injectable()
export class DownloadService implements DownloadServiceBase {
    // Providers are asked in this order. Later ones serve as backup for earlier ones.
    private providers: DownloadProvider[];

    public constructor(
        lastfmDownloadProvider: LastfmDownloadProvider,
        wikipediaDownloadProvider: WikipediaDownloadProvider,
        fanartDownloadProvider: FanartDownloadProvider,
        private settings: SettingsBase,
        private logger: Logger,
    ) {
        this.providers = [lastfmDownloadProvider, wikipediaDownloadProvider, fanartDownloadProvider];
    }

    public async getArtistAsync(artistName: string, languageCode: string): Promise<OnlineArtist | undefined> {
        if (!this.settings.downloadArtistInformation) {
            return undefined;
        }

        const artist: OnlineArtist | undefined = await this.getArtistInLanguageAsync(artistName, languageCode);

        if ((artist != undefined && this.hasBiography(artist)) || languageCode.toUpperCase() === 'EN') {
            return artist;
        }

        // No provider has a localized biography, so get an English one.
        const englishArtist: OnlineArtist | undefined = await this.getArtistInLanguageAsync(artistName, 'EN');

        if (englishArtist != undefined && this.hasBiography(englishArtist)) {
            return englishArtist;
        }

        return artist ?? englishArtist;
    }

    public async getSimilarArtistsAsync(artistName: string): Promise<OnlineSimilarArtist[]> {
        if (!this.settings.downloadArtistInformation) {
            return [];
        }

        const similarArtists: OnlineSimilarArtist[] | undefined = await this.getFromProvidersAsync(
            'getSimilarArtistsAsync',
            async (provider) => {
                const artists: OnlineSimilarArtist[] = await provider.getSimilarArtistsAsync(artistName);

                return artists.length === 0 ? undefined : artists;
            },
        );

        return similarArtists ?? [];
    }

    public async getArtistMusicBrainzIdAsync(artistName: string): Promise<string> {
        const musicBrainzId: string | undefined = await this.getFromProvidersAsync('getArtistMusicBrainzIdAsync', async (provider) => {
            const id: string = await provider.getArtistMusicBrainzIdAsync(artistName);

            return StringUtils.isNullOrWhiteSpace(id) ? undefined : id;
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

    private async getArtistInLanguageAsync(artistName: string, languageCode: string): Promise<OnlineArtist | undefined> {
        return await this.getFromProvidersAsync(
            'getArtistAsync',
            (provider) => provider.getArtistAsync(artistName, true, languageCode),
            (artist) => this.hasBiography(artist),
        );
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
