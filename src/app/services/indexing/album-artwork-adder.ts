import { Injectable } from '@angular/core';
import { AlbumArtwork } from '../../data/entities/album-artwork';
import { AlbumData } from '../../data/entities/album-data';
import { Track } from '../../data/entities/track';
import { Logger } from '../../common/logger';
import { IFileMetadata } from '../../common/metadata/i-file-metadata';
import { AlbumArtworkCacheId } from '../album-artwork-cache/album-artwork-cache-id';
import { AlbumArtworkGetter, AlbumArtworkLookupTimings } from './album-artwork-getter';
import { AlbumArtworkCacheServiceBase } from '../album-artwork-cache/album-artwork-cache.service.base';
import { AlbumArtworkRepositoryBase } from '../../data/repositories/album-artwork-repository.base';
import { TrackRepositoryBase } from '../../data/repositories/track-repository.base';
import { FileMetadataFactoryBase } from '../../common/metadata/file-metadata.factory.base';
import { NotificationServiceBase } from '../notification/notification.service.base';
import { SettingsBase } from '../../common/settings/settings.base';
import { StringUtils } from '../../common/utils/string-utils';
import { OnlineAlbumArtworkIndexer } from './online-album-artwork-indexer';

interface AlbumArtworkIndexingTimings extends AlbumArtworkLookupTimings {
    candidates: number;
    added: number;
    noTrack: number;
    noArtwork: number;
    cacheFailed: number;
    errors: number;
    trackLookupMilliseconds: number;
    metadataMilliseconds: number;
    cacheMilliseconds: number;
    databaseWriteMilliseconds: number;
}

@Injectable({ providedIn: 'root' })
export class AlbumArtworkAdder {
    public constructor(
        private albumArtworkCacheService: AlbumArtworkCacheServiceBase,
        private albumArtworkRepository: AlbumArtworkRepositoryBase,
        private trackRepository: TrackRepositoryBase,
        private fileMetadataFactory: FileMetadataFactoryBase,
        private notificationService: NotificationServiceBase,
        private logger: Logger,
        private albumArtworkGetter: AlbumArtworkGetter,
        private settings: SettingsBase,
        private onlineArtworkIndexer: OnlineAlbumArtworkIndexer,
    ) {}

    public async addAlbumArtworkForTracksThatNeedAlbumArtworkIndexingAsync(): Promise<void> {
        const started = performance.now();
        const timings: AlbumArtworkIndexingTimings = {
            candidates: 0,
            added: 0,
            noTrack: 0,
            noArtwork: 0,
            cacheFailed: 0,
            errors: 0,
            trackLookupMilliseconds: 0,
            metadataMilliseconds: 0,
            cacheMilliseconds: 0,
            databaseWriteMilliseconds: 0,
            embeddedMilliseconds: 0,
            externalMilliseconds: 0,
            onlineMilliseconds: 0,
            embeddedFound: 0,
            externalAttempts: 0,
            externalFound: 0,
            onlineAttempts: 0,
            onlineFound: 0,
        };
        try {
            const albumKeyIndex = this.settings.albumKeyIndex;

            const albumDataThatNeedsIndexing: AlbumData[] = this.trackRepository.getAlbumDataThatNeedsIndexing(albumKeyIndex) ?? [];
            timings.candidates = albumDataThatNeedsIndexing.length;

            if (albumDataThatNeedsIndexing.length === 0) {
                this.logger.info(
                    `Found no album data that needs indexing`,
                    'AlbumArtworkAdder',
                    'addAlbumArtworkForTracksThatNeedAlbumArtworkIndexingAsync',
                );

                return;
            }

            this.logger.info(
                `Found ${albumDataThatNeedsIndexing.length} album data that needs indexing`,
                'AlbumArtworkAdder',
                'addAlbumArtworkForTracksThatNeedAlbumArtworkIndexingAsync',
            );

            const numberOfAlbumArtwork: number = this.albumArtworkRepository.getNumberOfAlbumArtwork();

            // Only show this notification the 1st time indexing runs.
            if (numberOfAlbumArtwork === 0) {
                await this.notificationService.updatingAlbumArtworkAsync();
            }

            for (const albumData of albumDataThatNeedsIndexing) {
                try {
                    await this.addAlbumArtworkAsync(albumKeyIndex, albumData.albumKey, timings);
                } catch (e: unknown) {
                    timings.errors++;
                    this.logger.error(
                        e,
                        `Could not add album artwork for albumKey=${albumData.albumKey}`,
                        'AlbumArtworkAdder',
                        'addAlbumArtworkForTracksThatNeedAlbumArtworkIndexingAsync',
                    );
                }
            }
        } catch (e: unknown) {
            timings.errors++;
            this.logger.error(
                e,
                'Could not add album artwork for tracks that need album artwork indexing',
                'AlbumArtworkAdder',
                'addAlbumArtworkForTracksThatNeedAlbumArtworkIndexingAsync',
            );
        } finally {
            this.logger.info(
                `Album artwork timings: total=${Math.round(performance.now() - started)} ms, ` +
                    `track lookup=${Math.round(timings.trackLookupMilliseconds)} ms, metadata=${Math.round(timings.metadataMilliseconds)} ms, ` +
                    `embedded=${Math.round(timings.embeddedMilliseconds)} ms, external=${Math.round(timings.externalMilliseconds)} ms, ` +
                    `online=${Math.round(timings.onlineMilliseconds)} ms, cache resize/write=${Math.round(timings.cacheMilliseconds)} ms, ` +
                    `database writes=${Math.round(timings.databaseWriteMilliseconds)} ms. ` +
                    `Candidates=${timings.candidates}, added=${timings.added}, no track/blank key=${timings.noTrack}, ` +
                    `no artwork=${timings.noArtwork}, cache failed=${timings.cacheFailed}, errors=${timings.errors}; ` +
                    `embedded found=${timings.embeddedFound}, external found/attempts=${timings.externalFound}/${timings.externalAttempts}, ` +
                    `online found/attempts=${timings.onlineFound}/${timings.onlineAttempts}.`,
                'AlbumArtworkAdder',
                'addAlbumArtworkForTracksThatNeedAlbumArtworkIndexingAsync',
            );
        }
    }

    private async addAlbumArtworkAsync(albumKeyIndex: string, albumKey: string, timings: AlbumArtworkIndexingTimings): Promise<void> {
        if (StringUtils.isNullOrWhiteSpace(albumKey)) {
            timings.noTrack++;
            return;
        }

        let started = performance.now();
        let track: Track | undefined;
        try {
            track = this.trackRepository.getLastModifiedTrackForAlbumKeyAsync(albumKeyIndex, albumKey);
        } finally {
            timings.trackLookupMilliseconds += performance.now() - started;
        }

        if (track == undefined) {
            timings.noTrack++;
            return;
        }

        let albumArtwork: Buffer | undefined;

        try {
            let fileMetadata: IFileMetadata;
            started = performance.now();
            try {
                fileMetadata = await this.fileMetadataFactory.createAsync(track.path, { duration: false });
            } finally {
                timings.metadataMilliseconds += performance.now() - started;
            }
            albumArtwork = await this.albumArtworkGetter.getAlbumArtworkAsync(fileMetadata, false, timings);
            if (albumArtwork == undefined) {
                this.onlineArtworkIndexer.enqueue(albumKey, albumKeyIndex, fileMetadata);
            }
        } catch (e: unknown) {
            timings.errors++;
            this.logger.error(e, `Could not create file metadata for path='${track.path}'`, 'AlbumArtworkAdder', 'addAlbumArtworkAsync');
            return;
        }

        if (albumArtwork == undefined) {
            timings.noArtwork++;
            return;
        }

        started = performance.now();
        let albumArtworkCacheId: AlbumArtworkCacheId | undefined;
        try {
            albumArtworkCacheId = await this.albumArtworkCacheService.addArtworkDataToCacheAsync(albumArtwork);
        } finally {
            timings.cacheMilliseconds += performance.now() - started;
        }

        if (albumArtworkCacheId == undefined) {
            timings.cacheFailed++;
            return;
        }

        started = performance.now();
        try {
            this.trackRepository.disableNeedsAlbumArtworkIndexing(albumKeyIndex, albumKey);
            const newAlbumArtwork: AlbumArtwork = new AlbumArtwork(albumKey, albumArtworkCacheId.id);
            this.albumArtworkRepository.addAlbumArtwork(newAlbumArtwork);
            timings.added++;
        } finally {
            timings.databaseWriteMilliseconds += performance.now() - started;
        }
    }
}
