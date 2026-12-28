import { Injectable } from '@angular/core';
import { MusicBrainzApi, MusicBrainzArtist } from '../../common/api/musicbrainz/musicbrainz.api';
import { WikipediaApi, WikipediaArticle } from '../../common/api/wikipedia/wikipedia.api';
import { DownloadProvider } from './download-provider';
import { OnlineArtist } from './online-artist';

// Gets biographies from Wikipedia. MusicBrainz tells which article belongs to an artist.
@Injectable()
export class WikipediaDownloadProvider implements DownloadProvider {
    public readonly id: string = 'wikipedia';

    // Kept so asking for the same artist in another language doesn't search MusicBrainz again
    private lastArtist: { name: string; artist: MusicBrainzArtist } | undefined;

    public constructor(
        private musicBrainzApi: MusicBrainzApi,
        private wikipediaApi: WikipediaApi,
    ) {}

    public isAvailable(): boolean {
        return true;
    }

    public async getArtistAsync(artistName: string, correctName: boolean, languageCode: string): Promise<OnlineArtist | undefined> {
        const artist: MusicBrainzArtist | undefined = await this.findArtistAsync(artistName);

        if (artist == undefined) {
            return undefined;
        }

        const article: WikipediaArticle | undefined =
            artist.wikidataId === ''
                ? undefined
                : await this.wikipediaApi.getArticleAsync(artist.wikidataId, this.toWikipediaLanguage(languageCode));

        return {
            name: correctName ? artist.name : artistName,
            url: article?.url ?? '',
            musicBrainzId: artist.id,
            biography: this.escapeHtml(this.separateParagraphs(article?.introduction ?? '')),
            source: 'Wikipedia',
        };
    }

    private async findArtistAsync(artistName: string): Promise<MusicBrainzArtist | undefined> {
        if (this.lastArtist?.name === artistName) {
            return this.lastArtist.artist;
        }

        const musicBrainzId: string = await this.musicBrainzApi.getMusicBrainzIdAsync(artistName);

        if (musicBrainzId === '') {
            return undefined;
        }

        const artist: MusicBrainzArtist = await this.musicBrainzApi.getArtistAsync(musicBrainzId);
        this.lastArtist = { name: artistName, artist };

        return artist;
    }

    // Our language codes are not all the same as Wikipedia's, e.g. "pt-BR" and "JP"
    private toWikipediaLanguage(languageCode: string): string {
        const language: string = languageCode.toLowerCase().split('-')[0];

        if (!/^[a-z]{2,3}$/.test(language)) {
            return 'en';
        }

        return language === 'jp' ? 'ja' : language;
    }

    // Wikipedia puts each paragraph on its own line. An empty line between them keeps them apart on screen.
    private separateParagraphs(text: string): string {
        return text
            .split('\n')
            .map((x) => x.trim())
            .filter((x) => x !== '')
            .join('\n\n');
    }

    // Biographies are displayed as HTML
    private escapeHtml(text: string): string {
        return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }
}
