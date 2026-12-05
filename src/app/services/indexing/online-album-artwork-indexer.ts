import { Injectable, NgZone } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { Logger } from '../../common/logger';
import { IFileMetadata } from '../../common/metadata/i-file-metadata';
import { SettingsBase } from '../../common/settings/settings.base';
import { AlbumArtwork } from '../../data/entities/album-artwork';
import { AlbumArtworkRepositoryBase } from '../../data/repositories/album-artwork-repository.base';
import { AlbumArtworkCacheServiceBase } from '../album-artwork-cache/album-artwork-cache.service.base';
import { OnlineAlbumArtworkGetter } from './online-album-artwork-getter';

export interface AlbumArtworkChange {
    albumKey: string;
    artworkId: string;
}

@Injectable({ providedIn: 'root' })
export class OnlineAlbumArtworkIndexer {
    private generation = 0;
    private abortController = new AbortController();
    private collecting = false;
    private pending: { albumKey: string; albumKeyIndex: string; metadata: IFileMetadata }[] = [];
    private invalidatedAlbums = new Set<string>();
    private active: Promise<void> = Promise.resolve();
    private artworkChanged = new Subject<AlbumArtworkChange>();
    public readonly artworkChanged$: Observable<AlbumArtworkChange> = this.artworkChanged.asObservable();
    public get currentGeneration(): number {
        return this.generation;
    }

    public constructor(
        private artworkGetter: OnlineAlbumArtworkGetter,
        private cache: AlbumArtworkCacheServiceBase,
        private artworkRepository: AlbumArtworkRepositoryBase,
        private settings: SettingsBase,
        private logger: Logger,
        private zone: NgZone,
    ) {}

    public cancel(): void {
        this.abortController.abort();
        this.abortController = new AbortController();
        this.generation++;
        this.collecting = false;
        this.pending = [];
        this.invalidatedAlbums.clear();
    }

    public beginOfflinePass(): void {
        this.cancel();
        this.collecting = true;
    }

    public invalidateAlbum(albumKey: string): void {
        this.invalidatedAlbums.add(albumKey);
    }

    public enqueue(albumKey: string, albumKeyIndex: string, metadata: IFileMetadata): void {
        if (this.collecting && this.settings.downloadMissingAlbumCovers) {
            this.pending.push({ albumKey, albumKeyIndex, metadata });
        }
    }

    public start(generation: number = this.generation, ready: Promise<void> = Promise.resolve()): void {
        if (generation !== this.generation) return;
        this.collecting = false;
        const pending = this.pending;
        const signal = this.abortController.signal;
        this.pending = [];
        if (pending.length === 0) return;

        setTimeout(() => {
            void ready
                .then(() => {
                    if (generation !== this.generation) return;
                    this.active = this.active
                        .then(async () => {
                            if (generation !== this.generation) return;
                            const started = performance.now();
                            try {
                                await this.processAsync(pending, generation, signal);
                            } finally {
                                this.logger.info(
                                    `Online album artwork lookup: candidates=${pending.length}, time=${Math.round(performance.now() - started)} ms, cancelled=${generation !== this.generation || !this.settings.downloadMissingAlbumCovers}.`,
                                    'OnlineAlbumArtworkIndexer',
                                    'start',
                                );
                            }
                        })
                        .catch((error: unknown) => {
                            this.logger.error(error, 'Could not look up online album artwork', 'OnlineAlbumArtworkIndexer', 'start');
                        });
                })
                .catch((error: unknown) => {
                    this.logger.error(error, 'Could not wait for the UI refresh', 'OnlineAlbumArtworkIndexer', 'start');
                });
        }, 0);
    }

    private async processAsync(
        pending: { albumKey: string; albumKeyIndex: string; metadata: IFileMetadata }[],
        generation: number,
        signal: AbortSignal,
    ): Promise<void> {
        for (const candidate of pending) {
            if (generation !== this.generation || !this.settings.downloadMissingAlbumCovers) return;
            if (this.invalidatedAlbums.has(candidate.albumKey) || candidate.albumKeyIndex !== this.settings.albumKeyIndex) continue;

            try {
                const image = await this.artworkGetter.getOnlineArtworkAsync(candidate.metadata, signal);
                if (!image || generation !== this.generation || this.invalidatedAlbums.has(candidate.albumKey)) continue;

                const cacheId = await this.cache.addArtworkDataToCacheAsync(image);
                if (!cacheId) continue;

                if (
                    generation !== this.generation ||
                    !this.settings.downloadMissingAlbumCovers ||
                    candidate.albumKeyIndex !== this.settings.albumKeyIndex ||
                    this.invalidatedAlbums.has(candidate.albumKey)
                ) {
                    await this.cache.removeArtworkDataFromCacheAsync(cacheId.id);
                    continue;
                }

                let inserted: boolean;
                try {
                    const artwork = new AlbumArtwork(candidate.albumKey, cacheId.id);
                    inserted = this.artworkRepository.addAlbumArtworkIfMissing(artwork, candidate.albumKeyIndex);
                } catch (error: unknown) {
                    await this.cache.removeArtworkDataFromCacheAsync(cacheId.id);
                    throw error;
                }
                if (!inserted) {
                    await this.cache.removeArtworkDataFromCacheAsync(cacheId.id);
                    continue;
                }
                this.zone.run(() => this.artworkChanged.next({ albumKey: candidate.albumKey, artworkId: cacheId.id }));
            } catch (error: unknown) {
                if (signal.aborted) return;
                this.logger.error(
                    error,
                    `Could not add online album artwork for albumKey=${candidate.albumKey}`,
                    'OnlineAlbumArtworkIndexer',
                    'processAsync',
                );
            }
        }
    }
}
