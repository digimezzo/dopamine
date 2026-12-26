import { BehaviorSubject, Observable } from 'rxjs';

// Progress of the MIDI synthesis which the user is waiting for. Synthesis of preloaded tracks is not reported.
export class MidiSynthesisProgress {
    private static running: Map<string, number> = new Map();
    private static awaitedUrl: string | undefined;
    private static progress: BehaviorSubject<number | undefined> = new BehaviorSubject<number | undefined>(undefined);

    // Between 0 and 100, or undefined if the user isn't waiting for a synthesis
    public static progress$: Observable<number | undefined> = this.progress.asObservable();

    // Called by the players when a track should start, or with undefined when playback stops
    public static waitFor(url: string | undefined): void {
        this.awaitedUrl = url;
        this.emit();
    }

    public static report(url: string, percentage: number): void {
        this.running.set(url, percentage);
        this.emit();
    }

    public static finish(url: string): void {
        this.running.delete(url);

        // Prevents that a later synthesis in the background of the same track is reported
        if (this.awaitedUrl === url) {
            this.awaitedUrl = undefined;
        }

        this.emit();
    }

    private static emit(): void {
        const percentage: number | undefined = this.awaitedUrl == undefined ? undefined : this.running.get(this.awaitedUrl);

        if (percentage !== this.progress.value) {
            this.progress.next(percentage);
        }
    }
}
