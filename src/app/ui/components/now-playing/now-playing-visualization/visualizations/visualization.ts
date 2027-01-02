/** Everything a visualization needs to draw one frame. */
export interface VisualizationFrame {
    context: CanvasRenderingContext2D;
    width: number;
    height: number;
    /** Height at the bottom which is covered by the playback controls */
    inset: number;
    /** Lowest point which is not used by the title, artist and switcher */
    contentBottom: number;
    elapsed: number;
    /** 64 smoothed, logarithmically spaced frequency bands between 0 and 1 */
    bands: Float32Array;
    bass: number;
    mids: number;
    highs: number;
    colors: string[];
    isPaused: boolean;
    reduceMotion: boolean;
    /** Draws the album cover, or the Dopamine logo when there is none, as a circle */
    drawArtwork(x: number, y: number, radius: number): void;
}

/**
 * To add a visualization: implement this interface, add it to visualizations.ts and add its name to the translations.
 */
export interface Visualization {
    /** Saved in the settings, so it must not change */
    readonly id: string;
    /** Translation key */
    readonly name: string;
    draw(frame: VisualizationFrame): void;
}
