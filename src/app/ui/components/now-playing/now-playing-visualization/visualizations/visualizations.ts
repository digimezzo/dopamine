import { HorizonVisualization } from './horizon-visualization';
import { RingVisualization } from './ring-visualization';
import { Visualization } from './visualization';

export function createVisualizations(): Visualization[] {
    return [new RingVisualization(), new HorizonVisualization()];
}
