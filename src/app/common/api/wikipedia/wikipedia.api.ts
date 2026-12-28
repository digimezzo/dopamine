import { Injectable } from '@angular/core';
import fetch from 'node-fetch';
import { ProductInformation } from '../../application/product-information';

export interface WikipediaArticle {
    url: string;
    // Plain text. The start of the article, which is more than its introduction when that one is short.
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
    // An introduction shorter than this is extended with the paragraphs which follow it, up to the preferred length
    private readonly shortIntroductionLength: number = 300;
    private readonly preferredLength: number = 600;
    // Shorter lines are list items or titles rather than paragraphs
    private readonly minimumParagraphLength: number = 80;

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

        let introduction: string = await this.getExtractAsync(language, sitelink.title, true);

        if (introduction.length < this.shortIntroductionLength) {
            introduction = this.extend(introduction, await this.getExtractAsync(language, sitelink.title, false));
        }

        return { url: sitelink.url, introduction };
    }

    private async getExtractAsync(language: string, title: string, introductionOnly: boolean): Promise<string> {
        const parameters = new URLSearchParams({
            action: 'query',
            prop: 'extracts',
            explaintext: '1',
            redirects: '1',
            titles: title,
            format: 'json',
            formatversion: '2',
        });

        if (introductionOnly) {
            parameters.set('exintro', '1');
        }

        const response = await this.getAsync<ExtractResponse>(`https://${language}.wikipedia.org/w/api.php?${parameters.toString()}`);

        return response.query?.pages?.[0]?.extract?.trim() ?? '';
    }

    private extend(introduction: string, article: string): string {
        let text: string = introduction;

        // The article starts with the introduction. Section headings look like "== Title ==".
        for (const line of article.slice(introduction.length).split('\n')) {
            const paragraph: string = line.trim();

            if (text.length >= this.preferredLength) {
                break;
            }

            if (paragraph.length >= this.minimumParagraphLength && !paragraph.startsWith('==')) {
                text = text === '' ? paragraph : `${text}\n\n${paragraph}`;
            }
        }

        return text;
    }

    private async getAsync<T>(url: string): Promise<T> {
        const response = await fetch(url, { method: 'GET', headers: { 'User-Agent': this.userAgent }, timeout: 4000 });

        if (!response.ok) {
            throw new Error(`Request to ${new URL(url).host} failed with HTTP status ${response.status} (${response.statusText})`);
        }

        return (await response.json()) as T;
    }
}
