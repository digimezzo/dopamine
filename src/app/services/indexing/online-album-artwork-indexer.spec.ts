import { IMock, It, Mock, Times } from 'typemoq';
import { NgZone } from '@angular/core';
import { GuidFactory } from '../../common/guid.factory';
import { Logger } from '../../common/logger';
import { IFileMetadata } from '../../common/metadata/i-file-metadata';
import { AlbumArtworkRepositoryBase } from '../../data/repositories/album-artwork-repository.base';
import { AlbumArtworkCacheId } from '../album-artwork-cache/album-artwork-cache-id';
import { AlbumArtworkCacheServiceBase } from '../album-artwork-cache/album-artwork-cache.service.base';
import { SettingsMock } from '../../testing/settings-mock';
import { OnlineAlbumArtworkGetter } from './online-album-artwork-getter';
import { AlbumArtworkChange, OnlineAlbumArtworkIndexer } from './online-album-artwork-indexer';

describe('OnlineAlbumArtworkIndexer', () => {
    let getter: IMock<OnlineAlbumArtworkGetter>;
    let cache: IMock<AlbumArtworkCacheServiceBase>;
    let repository: IMock<AlbumArtworkRepositoryBase>;
    let settings: SettingsMock;
    let indexer: OnlineAlbumArtworkIndexer;
    let events: AlbumArtworkChange[];
    let metadata: IFileMetadata;

    beforeEach(() => {
        jest.useFakeTimers();
        getter = Mock.ofType<OnlineAlbumArtworkGetter>();
        cache = Mock.ofType<AlbumArtworkCacheServiceBase>();
        repository = Mock.ofType<AlbumArtworkRepositoryBase>();
        settings = new SettingsMock();
        settings.downloadMissingAlbumCovers = true;
        settings.albumKeyIndexMock = '';
        metadata = Mock.ofType<IFileMetadata>().object;
        const zone = Mock.ofType<NgZone>();
        zone.setup((x) => x.run(It.isAny())).returns((callback: () => void) => callback());
        indexer = new OnlineAlbumArtworkIndexer(
            getter.object,
            cache.object,
            repository.object,
            settings,
            Mock.ofType<Logger>().object,
            zone.object,
        );
        indexer.beginOfflinePass();
        events = [];
        indexer.artworkChanged$.subscribe((change) => events.push(change));
    });

    afterEach(() => jest.useRealTimers());

    it('runs lookups serially in the background and publishes only saved artwork', async () => {
        let completeFirst!: (image: Buffer | undefined) => void;
        const first = new Promise<Buffer | undefined>((resolve) => (completeFirst = resolve));
        const secondMetadata = Mock.ofType<IFileMetadata>().object;
        const image = Buffer.from([1]);
        const guid = Mock.ofType<GuidFactory>();
        guid.setup((x) => x.create()).returns(() => 'one');
        const cacheId = new AlbumArtworkCacheId(guid.object);
        getter.setup((x) => x.getOnlineArtworkAsync(metadata, It.isAny())).returns(() => first);
        getter.setup((x) => x.getOnlineArtworkAsync(secondMetadata, It.isAny())).returns(() => Promise.resolve(undefined));
        cache.setup((x) => x.addArtworkDataToCacheAsync(image)).returns(() => Promise.resolve(cacheId));
        repository.setup((x) => x.addAlbumArtworkIfMissing(It.isAny(), '')).returns(() => true);

        indexer.enqueue('first', '', metadata);
        indexer.enqueue('second', '', secondMetadata);
        indexer.start();
        getter.verify((x) => x.getOnlineArtworkAsync(It.isAny(), It.isAny()), Times.never());
        await jest.advanceTimersByTimeAsync(0);
        getter.verify((x) => x.getOnlineArtworkAsync(secondMetadata, It.isAny()), Times.never());
        completeFirst(image);
        await jest.advanceTimersByTimeAsync(0);

        getter.verify((x) => x.getOnlineArtworkAsync(secondMetadata, It.isAny()), Times.once());
        expect(events).toEqual([{ albumKey: 'first', artworkId: cacheId.id }]);
    });

    it.each(['cancel', 'manual edit'])('does not save a result invalidated by %s while a lookup is running', async (reason) => {
        let complete!: (image: Buffer | undefined) => void;
        getter.setup((x) => x.getOnlineArtworkAsync(metadata, It.isAny())).returns(() => new Promise((resolve) => (complete = resolve)));
        indexer.enqueue('album', '', metadata);
        indexer.start();
        await jest.advanceTimersByTimeAsync(0);
        if (reason === 'cancel') indexer.cancel();
        else indexer.invalidateAlbum('album');
        complete(Buffer.from([1]));
        await jest.advanceTimersByTimeAsync(0);

        cache.verify((x) => x.addArtworkDataToCacheAsync(It.isAny()), Times.never());
        repository.verify((x) => x.addAlbumArtworkIfMissing(It.isAny(), It.isAny()), Times.never());
        expect(events).toEqual([]);
    });

    it('aborts the active lookup and stops the remaining albums on cancellation', async () => {
        let activeSignal: AbortSignal | undefined;
        const nextMetadata = Mock.ofType<IFileMetadata>().object;
        getter
            .setup((x) => x.getOnlineArtworkAsync(metadata, It.isAny()))
            .returns(
                (_metadata: IFileMetadata | undefined, signal?: AbortSignal) =>
                    new Promise((_resolve, reject) => {
                        activeSignal = signal;
                        signal!.addEventListener('abort', () => reject(signal!.reason));
                    }),
            );
        indexer.enqueue('first', '', metadata);
        indexer.enqueue('second', '', nextMetadata);
        indexer.start();
        await jest.advanceTimersByTimeAsync(0);
        expect(activeSignal?.aborted).toBe(false);
        indexer.cancel();
        expect(activeSignal?.aborted).toBe(true);
        await jest.advanceTimersByTimeAsync(0);

        getter.verify((x) => x.getOnlineArtworkAsync(nextMetadata, It.isAny()), Times.never());
        repository.verify((x) => x.addAlbumArtworkIfMissing(It.isAny(), It.isAny()), Times.never());
        expect(events).toEqual([]);
    });

    it('waits for a cancelled in-flight lookup before starting the next pass', async () => {
        let complete!: (image: Buffer | undefined) => void;
        const secondMetadata = Mock.ofType<IFileMetadata>().object;
        getter.setup((x) => x.getOnlineArtworkAsync(metadata, It.isAny())).returns(() => new Promise((resolve) => (complete = resolve)));
        getter.setup((x) => x.getOnlineArtworkAsync(secondMetadata, It.isAny())).returns(() => Promise.resolve(undefined));
        indexer.enqueue('first', '', metadata);
        indexer.start();
        await jest.advanceTimersByTimeAsync(0);
        indexer.beginOfflinePass();
        indexer.enqueue('second', '', secondMetadata);
        indexer.start();
        await jest.advanceTimersByTimeAsync(0);
        getter.verify((x) => x.getOnlineArtworkAsync(secondMetadata, It.isAny()), Times.never());

        complete(undefined);
        await jest.advanceTimersByTimeAsync(0);
        getter.verify((x) => x.getOnlineArtworkAsync(secondMetadata, It.isAny()), Times.once());
    });

    it('waits for the UI refresh before starting lookups', async () => {
        let finishRefresh!: () => void;
        const ready = new Promise<void>((resolve) => (finishRefresh = resolve));
        getter.setup((x) => x.getOnlineArtworkAsync(metadata, It.isAny())).returns(() => Promise.resolve(undefined));
        indexer.enqueue('album', '', metadata);
        indexer.start(indexer.currentGeneration, ready);
        await jest.advanceTimersByTimeAsync(0);
        getter.verify((x) => x.getOnlineArtworkAsync(It.isAny(), It.isAny()), Times.never());
        finishRefresh();
        await jest.advanceTimersByTimeAsync(0);
        getter.verify((x) => x.getOnlineArtworkAsync(metadata, It.isAny()), Times.once());
    });

    it('does not start a stale pass after the UI refresh finishes', async () => {
        let finishRefresh!: () => void;
        const ready = new Promise<void>((resolve) => (finishRefresh = resolve));
        indexer.enqueue('album', '', metadata);
        indexer.start(indexer.currentGeneration, ready);
        await jest.advanceTimersByTimeAsync(0);
        indexer.cancel();
        finishRefresh();
        await jest.advanceTimersByTimeAsync(0);
        getter.verify((x) => x.getOnlineArtworkAsync(It.isAny(), It.isAny()), Times.never());
    });

    it('does not let a cancelled refresh barrier block a new pass', async () => {
        const neverReady = new Promise<void>(() => {});
        const newMetadata = Mock.ofType<IFileMetadata>().object;
        getter.setup((x) => x.getOnlineArtworkAsync(newMetadata, It.isAny())).returns(() => Promise.resolve(undefined));
        indexer.enqueue('old', '', metadata);
        indexer.start(indexer.currentGeneration, neverReady);
        await jest.advanceTimersByTimeAsync(0);
        indexer.beginOfflinePass();
        indexer.enqueue('new', '', newMetadata);
        indexer.start();
        await jest.advanceTimersByTimeAsync(0);
        getter.verify((x) => x.getOnlineArtworkAsync(newMetadata, It.isAny()), Times.once());
        getter.verify((x) => x.getOnlineArtworkAsync(metadata, It.isAny()), Times.never());
    });

    it('removes the cached file if artwork was added by another operation', async () => {
        const image = Buffer.from([1]);
        const cacheId = new AlbumArtworkCacheId(Mock.ofType<GuidFactory>().object);
        getter.setup((x) => x.getOnlineArtworkAsync(metadata, It.isAny())).returns(() => Promise.resolve(image));
        cache.setup((x) => x.addArtworkDataToCacheAsync(image)).returns(() => Promise.resolve(cacheId));
        repository.setup((x) => x.addAlbumArtworkIfMissing(It.isAny(), '')).returns(() => false);
        indexer.enqueue('album', '', metadata);
        indexer.start();
        await jest.advanceTimersByTimeAsync(0);

        cache.verify((x) => x.removeArtworkDataFromCacheAsync(cacheId.id), Times.once());
        expect(events).toEqual([]);
    });

    it('cleans up a cached result when a refresh starts during the cache write', async () => {
        const image = Buffer.from([1]);
        const cacheId = new AlbumArtworkCacheId(Mock.ofType<GuidFactory>().object);
        let finishCache!: (id: AlbumArtworkCacheId | undefined) => void;
        getter.setup((x) => x.getOnlineArtworkAsync(metadata, It.isAny())).returns(() => Promise.resolve(image));
        cache.setup((x) => x.addArtworkDataToCacheAsync(image)).returns(() => new Promise((resolve) => (finishCache = resolve)));
        indexer.enqueue('album', '', metadata);
        indexer.start();
        await jest.advanceTimersByTimeAsync(0);
        indexer.cancel();
        finishCache(cacheId);
        await jest.advanceTimersByTimeAsync(0);

        cache.verify((x) => x.removeArtworkDataFromCacheAsync(cacheId.id), Times.once());
        repository.verify((x) => x.addAlbumArtworkIfMissing(It.isAny(), It.isAny()), Times.never());
        expect(events).toEqual([]);
    });

    it('does not queue online requests when downloads are disabled', async () => {
        settings.downloadMissingAlbumCovers = false;
        indexer.enqueue('album', '', metadata);
        indexer.start();
        await jest.advanceTimersByTimeAsync(0);
        getter.verify((x) => x.getOnlineArtworkAsync(It.isAny(), It.isAny()), Times.never());
    });
});
