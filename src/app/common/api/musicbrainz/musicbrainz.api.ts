import { Injectable } from '@angular/core';
import { loadEsm } from 'load-esm';
import type {
    CoverArtArchiveApi,
    IArtistList,
    IArtistMatch,
    ICoversInfo,
    IImage,
    IRecording,
    MusicBrainzApi as MusicBrainzClient,
} from 'musicbrainz-api';
import { ProductInformation } from '../../application/product-information';

@Injectable()
export class MusicBrainzApi {
    private module: Promise<typeof import('musicbrainz-api')> | undefined;
    private tagMapping: Promise<typeof import('musicbrainz-api/tags')> | undefined;
    private client: Promise<MusicBrainzClient> | undefined;
    private coverArtArchive: Promise<CoverArtArchiveApi> | undefined;

    public async getMusicBrainzIdAsync(artistName: string): Promise<string> {
        artistName = this.normalize(artistName);
        const client: MusicBrainzClient = await this.getClientAsync();
        // https://musicbrainz.org/doc/MusicBrainz_API/Search#Artist
        const result: IArtistList = await client.search('artist', { query: `artist:"${this.escape(artistName)}"` });

        return this.getArtistByNameOrAlias(result.artists ?? [], artistName)?.id ?? '';
    }

    public async getRecordingAsync(recordingId: string): Promise<IRecording> {
        const [client, tagMapping] = await Promise.all([this.getClientAsync(), this.getTagMappingAsync()]);

        // Everything toTagPatch() maps: per release, the medium holding this recording; the recording's credits
        // and its work, with the work's composers, lyricists and writers.
        return client.lookup('recording', recordingId, tagMapping.RECORDING_TAG_INCLUDES);
    }

    /**
     * musicbrainz-api's mapping of a recording lookup to tags under music-metadata's common names, as Picard tags files.
     */
    public getTagMappingAsync(): Promise<typeof import('musicbrainz-api/tags')> {
        // ESM-only, like musicbrainz-api itself.
        this.tagMapping ??= loadEsm<typeof import('musicbrainz-api/tags')>('musicbrainz-api/tags');

        return this.tagMapping;
    }

    /**
     * The release group's front cover on the Cover Art Archive, at most 1200 pixels: originals can be several megabytes.
     * @returns undefined when the release group has no front cover.
     */
    public async getReleaseGroupFrontCoverUrlAsync(releaseGroupId: string): Promise<string | undefined> {
        const [module, coverArtArchive] = await Promise.all([this.getModuleAsync(), this.getCoverArtArchiveAsync()]);
        // Null for a release group without art.
        const covers: ICoversInfo | null = await coverArtArchive.getReleaseGroupCovers(releaseGroupId);
        const front: IImage | undefined = module.findFrontImage(covers);

        return front === undefined ? undefined : (front.thumbnails['1200'] ?? front.image);
    }

    // musicbrainz-api is ESM-only: load it through the Node loader.
    private getModuleAsync(): Promise<typeof import('musicbrainz-api')> {
        this.module ??= loadEsm<typeof import('musicbrainz-api')>('musicbrainz-api');

        return this.module;
    }

    private getCoverArtArchiveAsync(): Promise<CoverArtArchiveApi> {
        this.coverArtArchive ??= this.getModuleAsync().then((module) => new module.CoverArtArchiveApi());

        return this.coverArtArchive;
    }

    // Keep one client, so its rate limiter covers all requests.
    private getClientAsync(): Promise<MusicBrainzClient> {
        this.client ??= this.getModuleAsync().then(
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
