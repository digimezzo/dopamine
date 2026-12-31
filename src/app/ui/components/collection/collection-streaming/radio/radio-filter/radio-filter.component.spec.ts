import { RadioFilterComponent } from './radio-filter.component';

describe('RadioFilterComponent', () => {
    function createFilter(): RadioFilterComponent {
        const filter = new RadioFilterComponent();
        filter.options = [
            { value: 'rock', name: 'Rock' },
            { value: 'classic rock', name: 'Classic rock' },
            { value: 'CI', name: 'Côte d’Ivoire' },
        ];

        return filter;
    }

    it('should match anywhere in a name, ignoring case and accents', () => {
        const filter = createFilter();

        filter.text = 'ROCK';
        expect(filter.matches.map((x) => x.value)).toEqual(['rock', 'classic rock']);

        filter.text = 'cote';
        expect(filter.matches.map((x) => x.value)).toEqual(['CI']);
    });

    it('should emit only a changed value', () => {
        const filter = createFilter();
        const values: string[] = [];
        filter.valueChange.subscribe((x) => values.push(x));

        filter.select('rock');
        filter.select('rock');

        expect(values).toEqual(['rock']);
    });
});
