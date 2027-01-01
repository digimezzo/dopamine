import { Visualization } from './visualization';
import { createVisualizations } from './visualizations';

describe('createVisualizations', () => {
    it('should give every visualization a unique id', () => {
        const ids: string[] = createVisualizations().map((x: Visualization) => x.id);

        expect(new Set(ids).size).toEqual(ids.length);
    });
});
