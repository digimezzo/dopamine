import { Injectable } from '@angular/core';
import { loadEsm } from 'load-esm';
import type { IArtistList, IArtistMatch, MusicBrainzApi as MusicBrainzClient } from 'musicbrainz-api';
import { ProductInformation } from '../../application/product-information';

export interface MusicBrainzArtist {
    id: string;
    name: string;
    // Empty when MusicBrainz doesn't link to Wikidata
    wikidataId: string;
}

@Injectable()
export class MusicBrainzApi {
    private client: Promise<MusicBrainzClient> | undefined;

    public async getMusicBrainzIdAsync(artistName: string): Promise<string> {
        artistName = this.normalize(artistName);
        const client: MusicBrainzClient = await this.getClientAsync();
        // https://musicbrainz.org/doc/MusicBrainz_API/Search#Artist
        const result: IArtistList = await client.search('artist', { query: `artist:"${this.escape(artistName)}"` });

        return this.getArtistByNameOrAlias(result.artists ?? [], artistName)?.id ?? '';
    }

    public async getArtistAsync(musicBrainzId: string): Promise<MusicBrainzArtist> {
        const client: MusicBrainzClient = await this.getClientAsync();
        // https://musicbrainz.org/doc/MusicBrainz_API#Lookups
        const artist = await client.lookup('artist', musicBrainzId, ['url-rels']);
        const wikidataUrl: string = artist.relations?.find((x) => x.type === 'wikidata')?.url?.resource ?? '';

        return { id: artist.id, name: artist.name, wikidataId: wikidataUrl.split('/').pop() ?? '' };
    }

    // musicbrainz-api is ESM-only: load it through the Node loader, and keep one client so its rate limiter covers all requests.
    private getClientAsync(): Promise<MusicBrainzClient> {
        this.client ??= loadEsm<typeof import('musicbrainz-api')>('musicbrainz-api').then(
            (module) =>
                new module.MusicBrainzApi({
                    appName: ProductInformation.applicationName,
                    appVersion: ProductInformation.applicationVersion,
                    appContactInfo: 'https://github.com/digimezzo/dopamine',
                }),
        );

        return this.client;
    }

    private normalize(artistName: string): string {
        return artistName.replace(/'/g, '’').normalize('NFKC').toLowerCase();
    }

    private escape(phrase: string): string {
        return phrase.replace(/[\\"]/g, '\\$&');
    }

    private getArtistByNameOrAlias(artists: IArtistMatch[], artistName: string): IArtistMatch | undefined {
        for (const artist of artists) {
            if (artist.name?.toLowerCase() === artistName) {
                return artist;
            }

            for (const alias of artist.aliases ?? []) {
                if (alias.name?.toLowerCase() === artistName) {
                    return artist;
                }
            }
        }
    }
}
