import { RadioTitle } from './radio-title';

describe('RadioTitle', () => {
    it('should split on the first separator', () => {
        const title = new RadioTitle('Artist - Song - Live');

        expect(title.artist).toEqual('Artist');
        expect(title.title).toEqual('Song - Live');
    });

    it.each(['Jingle', 'Jay-Z', ' - Song', 'Artist - '])('should keep "%s" as it is', (rawTitle) => {
        const title = new RadioTitle(rawTitle);

        expect(title.artist).toEqual('');
        expect(title.title).toEqual(rawTitle);
    });
});
