import { Injectable } from '@angular/core';
import { Constants } from '../../../../../common/application/constants';
import { MetadataService } from '../../../../../services/metadata/metadata.service';
import { TrackModel } from '../../../../../services/track/track-model';

@Injectable()
export class TrackArtworkService {
    private readonly cache = new Map<TrackModel, Promise<string>>();
    private readonly waiting: (() => void)[] = [];
    private active = 0;

    public constructor(private metadata: MetadataService) {}

    public async loadAsync(track: TrackModel, isCurrent: () => boolean): Promise<string> {
        const cached = this.cache.get(track);
        if (cached) {
            return cached;
        }

        // Virtual scrolling can recycle a row while earlier requests are reading tags.
        if (this.active >= 2) {
            await new Promise<void>((ready) => this.waiting.push(ready));
        } else {
            this.active++;
        }

        try {
            if (!isCurrent()) {
                return '';
            }

            const existing = this.cache.get(track);
            if (existing) {
                return existing;
            }

            const request = this.metadata
                .createAlbumImageUrlAsync(track, 180)
                .then((url) => (url === Constants.emptyImage ? '' : url))
                .catch(() => '');
            this.cache.set(track, request);
            if (this.cache.size > 200) {
                this.cache.delete(this.cache.keys().next().value!);
            }

            return await request;
        } finally {
            const next = this.waiting.shift();
            if (next) {
                next();
            } else {
                this.active--;
            }
        }
    }
}
