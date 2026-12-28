import { Injectable } from '@angular/core';
import { Logger } from '../../common/logger';
import { SettingsBase } from '../../common/settings/settings.base';
import { StringUtils } from '../../common/utils/string-utils';
import { DownloadProvider } from './download-provider';
import { DownloadServiceBase } from './download.service.base';
import { LastfmDownloadProvider } from './lastfm-download.provider';
import { OnlineArtist } from './online-artist';

@Injectable()
export class DownloadService implements DownloadServiceBase {
    // Providers are asked in this order. Later ones serve as backup for earlier ones.
    private providers: DownloadProvider[];

    public constructor(
        lastfmDownloadProvider: LastfmDownloadProvider,
        private settings: SettingsBase,
        private logger: Logger,
    ) {
        this.providers = [lastfmDownloadProvider];
    }

    public async getArtistAsync(artistName: string, languageCode: string): Promise<OnlineArtist | undefined> {
        if (!this.settings.downloadArtistInformation) {
            return undefined;
        }

        return await this.getFromProvidersAsync(
            (provider) => this.getLocalizedArtistAsync(provider, artistName, languageCode),
            (artist) => this.hasBiography(artist),
        );
    }

    public async getArtistMusicBrainzIdAsync(artistName: string): Promise<string> {
        const musicBrainzId: string | undefined = await this.getFromProvidersAsync(async (provider) => {
            const artist: OnlineArtist | undefined = await provider.getArtistAsync(artistName, false, 'EN');

            return StringUtils.isNullOrWhiteSpace(artist?.musicBrainzId) ? undefined : artist!.musicBrainzId;
        });

        return musicBrainzId ?? '';
    }

    public async getAlbumArtworkUrlAsync(artistName: string, albumTitle: string): Promise<string> {
        const artworkUrl: string | undefined = await this.getFromProvidersAsync(async (provider) => {
            const url: string = await provider.getAlbumArtworkUrlAsync(artistName, albumTitle);

            return StringUtils.isNullOrWhiteSpace(url) ? undefined : url;
        });

        return artworkUrl ?? '';
    }

    private async getLocalizedArtistAsync(
        provider: DownloadProvider,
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
    private async getFromProvidersAsync<T>(
        request: (provider: DownloadProvider) => Promise<T | undefined>,
        isComplete: (result: T) => boolean = () => true,
    ): Promise<T | undefined> {
        let partialResult: T | undefined;
        let failure: { error: unknown } | undefined;

        for (const provider of this.providers.filter((x) => x.isAvailable())) {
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
