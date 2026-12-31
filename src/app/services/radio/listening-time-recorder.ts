import { Injectable } from '@angular/core';
import { Logger } from '../../common/logger';
import { RadioStationService } from './radio-station.service';

const TICK_MILLISECONDS = 5000;
const SAVE_MILLISECONDS = 60000;
// A longer gap means that the computer was asleep. Ticks can be up to a minute apart when the window is in the background.
const MAXIMUM_GAP_MILLISECONDS = 90000;

/**
 * Counts how long a station plays, and saves it regularly, so that little is lost when the application closes unexpectedly.
 */
@Injectable({ providedIn: 'root' })
export class ListeningTimeRecorder {
    private radioStationId: number | undefined;
    private ticker: ReturnType<typeof setInterval> | undefined;
    private lastTick: number = 0;
    private unsavedMilliseconds: number = 0;

    public constructor(
        private radioStationService: RadioStationService,
        private logger: Logger,
    ) {
        window.addEventListener('beforeunload', () => {
            this.count();
            this.save();
        });
    }

    public start(radioStationId: number): void {
        this.stop();
        this.radioStationId = radioStationId;
        this.lastTick = Date.now();
        this.ticker = setInterval(() => {
            this.count();

            if (this.unsavedMilliseconds >= SAVE_MILLISECONDS) {
                this.save();
            }
        }, TICK_MILLISECONDS);
    }

    public stop(): void {
        if (this.radioStationId == undefined) {
            return;
        }

        this.count();
        this.save();
        clearInterval(this.ticker);
        this.radioStationId = undefined;
        this.unsavedMilliseconds = 0;
    }

    private count(): void {
        if (this.radioStationId == undefined) {
            return;
        }

        const now: number = Date.now();
        const elapsed: number = now - this.lastTick;
        this.lastTick = now;

        if (elapsed > 0 && elapsed <= MAXIMUM_GAP_MILLISECONDS) {
            this.unsavedMilliseconds += elapsed;
        }
    }

    // Whole seconds are saved, the rest is kept for the next time
    private save(): void {
        const seconds: number = Math.floor(this.unsavedMilliseconds / 1000);

        if (this.radioStationId == undefined || seconds === 0) {
            return;
        }

        try {
            this.radioStationService.addSecondsPlayed(this.radioStationId, seconds);
            this.unsavedMilliseconds -= seconds * 1000;
        } catch (e: unknown) {
            this.logger.error(e, 'Could not save the listening time', 'ListeningTimeRecorder', 'save');
        }
    }
}
