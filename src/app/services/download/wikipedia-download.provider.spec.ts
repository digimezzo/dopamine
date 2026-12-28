import { IMock, It, Mock, Times } from 'typemoq';
import { MusicBrainzApi } from '../../common/api/musicbrainz/musicbrainz.api';
import { WikipediaApi } from '../../common/api/wikipedia/wikipedia.api';
import { OnlineArtist } from './online-artist';
import { WikipediaDownloadProvider } from './wikipedia-download.provider';

describe('WikipediaDownloadProvider', () => {
    let musicBrainzApiMock: IMock<MusicBrainzApi>;
    let wikipediaApiMock: IMock<WikipediaApi>;
    let provider: WikipediaDownloadProvider;

    beforeEach(() => {
        musicBrainzApiMock = Mock.ofType(MusicBrainzApi);
        wikipediaApiMock = Mock.ofType(WikipediaApi);
        musicBrainzApiMock.setup((x) => x.getMusicBrainzIdAsync('artist')).returns(() => Promise.resolve('id'));
        musicBrainzApiMock
            .setup((x) => x.getArtistAsync('id'))
            .returns(() => Promise.resolve({ id: 'id', name: 'Artist', wikidataId: 'Q1' }));
        provider = new WikipediaDownloadProvider(musicBrainzApiMock.object, wikipediaApiMock.object);
    });

    it('should return the escaped introduction of the article', async () => {
        wikipediaApiMock
            .setup((x) => x.getArticleAsync('Q1', 'de'))
            .returns(() => Promise.resolve({ url: 'url', introduction: 'A <b> & C' }));

        const artist: OnlineArtist | undefined = await provider.getArtistAsync('artist', true, 'DE');

        expect(artist).toEqual({ name: 'Artist', url: 'url', musicBrainzId: 'id', biography: 'A &lt;b&gt; &amp; C', source: 'Wikipedia' });
    });

    it('should separate the paragraphs with exactly one empty line', async () => {
        wikipediaApiMock
            .setup((x) => x.getArticleAsync('Q1', 'en'))
            .returns(() => Promise.resolve({ url: 'url', introduction: 'First.\nSecond.\n\n\nThird.' }));

        const artist: OnlineArtist | undefined = await provider.getArtistAsync('artist', true, 'EN');

        expect(artist?.biography).toEqual('First.\n\nSecond.\n\nThird.');
    });

    it.each([
        ['EN', 'en'],
        ['pt-BR', 'pt'],
        ['JP', 'ja'],
        ['کهدر', 'en'],
    ])('should use the Wikipedia language for "%s"', async (languageCode, language) => {
        await provider.getArtistAsync('artist', true, languageCode);

        wikipediaApiMock.verify((x) => x.getArticleAsync('Q1', language), Times.once());
    });

    it('should search MusicBrainz only once for the same artist', async () => {
        await provider.getArtistAsync('artist', true, 'DE');
        await provider.getArtistAsync('artist', true, 'EN');

        musicBrainzApiMock.verify((x) => x.getMusicBrainzIdAsync(It.isAny()), Times.once());
    });

    it('should return undefined when MusicBrainz does not know the artist', async () => {
        musicBrainzApiMock.setup((x) => x.getMusicBrainzIdAsync('unknown')).returns(() => Promise.resolve(''));

        expect(await provider.getArtistAsync('unknown', true, 'EN')).toBeUndefined();
    });
});
