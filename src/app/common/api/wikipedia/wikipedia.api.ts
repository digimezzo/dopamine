import { Injectable } from '@angular/core';
import fetch from 'node-fetch';
import { ProductInformation } from '../../application/product-information';

export interface WikipediaArticle {
    url: string;
    // Plain text. Empty when the article has no introduction.
    introduction: string;
}

interface WikidataResponse {
    entities?: Record<string, { sitelinks?: Record<string, { title: string; url: string }> }>;
}

interface ExtractResponse {
    query?: { pages?: { extract?: string }[] };
}

@Injectable()
export class WikipediaApi {
    // Wikimedia heavily limits applications which don't identify themselves
    private readonly userAgent: string = `${ProductInformation.applicationName}/${ProductInformation.applicationVersion} (https://github.com/digimezzo/dopamine)`;

    // Returns the introduction of the article about a Wikidata item, or undefined if there is no article in that language.
    public async getArticleAsync(wikidataId: string, language: string): Promise<WikipediaArticle | undefined> {
        const site: string = `${language}wiki`;
        const entityParameters = new URLSearchParams({
            action: 'wbgetentities',
            ids: wikidataId,
            props: 'sitelinks/urls',
            sitefilter: site,
            format: 'json',
        });
        const entityResponse = await this.getAsync<WikidataResponse>(`https://www.wikidata.org/w/api.php?${entityParameters.toString()}`);
        const sitelink = entityResponse.entities?.[wikidataId]?.sitelinks?.[site];

        if (sitelink == undefined) {
            return undefined;
        }

        const extractParameters = new URLSearchParams({
            action: 'query',
            prop: 'extracts',
            exintro: '1',
            explaintext: '1',
            redirects: '1',
            titles: sitelink.title,
            format: 'json',
            formatversion: '2',
        });
        const extractResponse = await this.getAsync<ExtractResponse>(
            `https://${language}.wikipedia.org/w/api.php?${extractParameters.toString()}`,
        );

        return { url: sitelink.url, introduction: extractResponse.query?.pages?.[0]?.extract ?? '' };
    }

    private async getAsync<T>(url: string): Promise<T> {
        const response = await fetch(url, { method: 'GET', headers: { 'User-Agent': this.userAgent }, timeout: 4000 });

        if (!response.ok) {
            throw new Error(`Request to ${new URL(url).host} failed with HTTP status ${response.status} (${response.statusText})`);
        }

        return (await response.json()) as T;
    }
}
