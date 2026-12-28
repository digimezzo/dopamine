import fetch from 'node-fetch';
import { WikipediaApi, WikipediaArticle } from './wikipedia.api';

jest.mock('node-fetch', () => jest.fn());

describe('WikipediaApi', () => {
    const fetchMock = fetch as unknown as jest.Mock;

    beforeEach(() => {
        fetchMock.mockReset();
    });

    function respondWith(introduction: string, article: string): void {
        fetchMock.mockImplementation((url: string) => {
            const body = url.includes('wikidata.org')
                ? { entities: { Q1: { sitelinks: { enwiki: { title: 'Artist', url: 'url' } } } } }
                : { query: { pages: [{ extract: url.includes('exintro') ? introduction : article }] } };

            return Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
        });
    }

    it('should only request the introduction when it is long enough', async () => {
        const introduction: string = 'a'.repeat(300);
        respondWith(introduction, 'unused');

        const result: WikipediaArticle | undefined = await new WikipediaApi().getArticleAsync('Q1', 'en');

        expect(result).toEqual({ url: 'url', introduction });
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('should extend a short introduction with the following paragraphs, without headings and short lines', async () => {
        const first: string = 'b'.repeat(400);
        const second: string = 'c'.repeat(400);
        const third: string = 'd'.repeat(400);
        respondWith('Short.', `Short.\n\n\n== History ==\nAlbum (1999)\n${first}\n${second}\n${third}`);

        const result: WikipediaArticle | undefined = await new WikipediaApi().getArticleAsync('Q1', 'en');

        expect(result?.introduction).toEqual(`Short.\n\n${first}\n\n${second}`);
    });

    it('should keep a short introduction when the article has nothing more', async () => {
        respondWith('Short.', 'Short.');

        const result: WikipediaArticle | undefined = await new WikipediaApi().getArticleAsync('Q1', 'en');

        expect(result?.introduction).toEqual('Short.');
    });
});
