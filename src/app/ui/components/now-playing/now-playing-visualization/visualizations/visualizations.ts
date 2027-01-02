import { DjVisualization } from './dj-visualization';
import { HorizonVisualization } from './horizon-visualization';
import { RingVisualization } from './ring-visualization';
import { TunnelVisualization } from './tunnel-visualization';
import { Visualization } from './visualization';

export function createVisualizations(): Visualization[] {
    return [new RingVisualization(), new HorizonVisualization(), new TunnelVisualization(), new DjVisualization()];
}
