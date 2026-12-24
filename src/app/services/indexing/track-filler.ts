import { Injectable } from '@angular/core';
import { AlbumKeyGenerator } from '../../data/album-key-generator';
import { Track } from '../../data/entities/track';
import { DateTime } from '../../common/date-time';
import { Logger } from '../../common/logger';
import { IFileMetadata } from '../../common/metadata/i-file-metadata';
import { MimeTypes } from '../../common/metadata/mime-types';
import { StringUtils } from '../../common/utils/string-utils';
import { TrackFieldCreator } from './track-field-creator';
import { FileAccessBase } from '../../common/io/file-access.base';
import { FileMetadataFactoryBase } from '../../common/metadata/file-metadata.factory.base';
import { MetadataPatcher } from '../../common/metadata/metadata-patcher';
import { ArtistsKeyGenerator } from '../../data/artists-key-generator';

@Injectable()
export class TrackFiller {
    public constructor(
        private fileMetadataFactory: FileMetadataFactoryBase,
        private trackFieldCreator: TrackFieldCreator,
        private metadataPatcher: MetadataPatcher,
        private albumKeyGenerator: AlbumKeyGenerator,
        private artistsKeyGenerator: ArtistsKeyGenerator,
        private fileAccess: FileAccessBase,
        private mimeTypes: MimeTypes,
        private dateTime: DateTime,
        private logger: Logger,
    ) {}

    public async addFileMetadataToTrackAsync(track: Track, fillOnlyEssentialMetadata: boolean): Promise<Track> {
        try {
            const fileMetadata: IFileMetadata = await this.fileMetadataFactory.createAsync(track.path);
            return this.addGivenFileMetadataToTrackAsync(track, fileMetadata, fillOnlyEssentialMetadata);
        } catch (e: unknown) {
            this.logger.error(
                e,
                `Error while retrieving tag information for file ${track.path}`,
                'TrackFiller',
                'addFileMetadataToTrackAsync',
            );
        }

        return track;
    }

    public async addGivenFileMetadataToTrackAsync(
        track: Track,
        fileMetadata: IFileMetadata,
        fillOnlyEssentialMetadata: boolean,
    ): Promise<Track> {
        try {
            track.artists = this.trackFieldCreator.createMultiTextField(
                this.metadataPatcher.joinUnsplittableMetadata(fileMetadata.artists),
            );

            const fileRating: number = this.trackFieldCreator.createNumberField(fileMetadata.rating);
            if (fileRating !== 0) {
                track.rating = fileRating;
            }
            track.fileName = this.fileAccess.getFileName(track.path);
            track.duration = this.trackFieldCreator.createNumberField(fileMetadata.durationInMilliseconds);
            track.trackTitle = this.trackFieldCreator.createTextField(fileMetadata.title);
            track.trackNumber = this.trackFieldCreator.createNumberField(fileMetadata.trackNumber);
            track.fileSize = this.fileAccess.getFileSizeInBytes(track.path);
            track.albumKey = this.albumKeyGenerator.generateAlbumKey(
                fileMetadata.album,
                this.metadataPatcher.joinUnsplittableMetadata(fileMetadata.albumArtists),
            );
            track.albumKey2 = this.albumKeyGenerator.generateAlbumKey2(fileMetadata.album);
            track.albumKey3 = this.albumKeyGenerator.generateAlbumKey3(this.fileAccess.getDirectoryPath(track.path));
            
            track.artistsKey = this.artistsKeyGenerator.generateArtistsKey(track.artists);

            track.replayGainTrackGain = this.trackFieldCreator.createNumberField(fileMetadata.replayGainTrackGain);
            track.replayGainTrackPeak = this.trackFieldCreator.createNumberField(fileMetadata.replayGainTrackPeak);
            track.replayGainAlbumGain = this.trackFieldCreator.createNumberField(fileMetadata.replayGainAlbumGain);
            track.replayGainAlbumPeak = this.trackFieldCreator.createNumberField(fileMetadata.replayGainAlbumPeak);
            track.genres = this.trackFieldCreator.createMultiTextField(this.metadataPatcher.joinUnsplittableMetadata(fileMetadata.genres));
            track.albumTitle = this.trackFieldCreator.createTextField(fileMetadata.album);
            track.albumArtists = this.trackFieldCreator.createMultiTextField(
                this.metadataPatcher.joinUnsplittableMetadata(fileMetadata.albumArtists),
            );
            track.mimeType = this.getMimeType(track.path);
            track.bitRate = this.trackFieldCreator.createNumberField(fileMetadata.bitRate);
            track.sampleRate = this.trackFieldCreator.createNumberField(fileMetadata.sampleRate);
            track.trackCount = this.trackFieldCreator.createNumberField(fileMetadata.trackCount);
            track.discNumber = this.trackFieldCreator.createNumberField(fileMetadata.discNumber);
            track.discCount = this.trackFieldCreator.createNumberField(fileMetadata.discCount);
            track.year = this.trackFieldCreator.createNumberField(fileMetadata.year);
            track.hasLyrics = this.getHasLyrics(fileMetadata.lyrics);
            track.composers = this.trackFieldCreator.createMultiTextField(
                this.metadataPatcher.joinUnsplittableMetadata(fileMetadata.composers),
            );
            track.conductor = this.trackFieldCreator.createTextField(fileMetadata.conductor);
            track.beatsPerMinute = this.trackFieldCreator.createNumberField(fileMetadata.beatsPerMinute);

            // Tag fields are already parsed above, so they are always filled. Only the extra file system
            // calls are skipped for tracks that are not in the collection (e.g. Folders view, opened files).
            if (!fillOnlyEssentialMetadata) {
                const dateNowTicks: number = this.dateTime.convertDateToTicks(new Date());

                // Keep the original date when a track is updated. New tracks don't have a date yet.
                track.dateAdded ||= dateNowTicks;
                track.dateFileCreated = this.fileAccess.getDateCreatedInTicks(track.path);
                track.dateLastSynced = dateNowTicks;
                track.dateFileModified = this.fileAccess.getDateModifiedInTicks(track.path);
            }

            track.needsIndexing = 0;
            track.needsAlbumArtworkIndexing = 1;
            track.indexingSuccess = 1;
            track.indexingFailureReason = '';
        } catch (e: unknown) {
            track.indexingSuccess = 0;

            track.indexingFailureReason = e instanceof Error ? e.message : 'Unknown error';

            this.logger.error(
                e,
                `Error while retrieving tag information for file ${track.path}`,
                'TrackFiller',
                'addGivenFileMetadataToTrackAsync',
            );
        }

        return track;
    }

    public async addReplayGainMetadataToTrackAsync(track: Track): Promise<Track> {
        try {
            const fileMetadata: IFileMetadata = await this.fileMetadataFactory.createAsync(track.path, {
                duration: false,
                skipCovers: true,
            });

            track.replayGainTrackGain = this.trackFieldCreator.createNumberField(fileMetadata.replayGainTrackGain);
            track.replayGainTrackPeak = this.trackFieldCreator.createNumberField(fileMetadata.replayGainTrackPeak);
            track.replayGainAlbumGain = this.trackFieldCreator.createNumberField(fileMetadata.replayGainAlbumGain);
            track.replayGainAlbumPeak = this.trackFieldCreator.createNumberField(fileMetadata.replayGainAlbumPeak);
            track.indexingSuccess = 1;
            track.indexingFailureReason = '';
        } catch (e: unknown) {
            track.indexingSuccess = 0;
            track.indexingFailureReason = e instanceof Error ? e.message : 'Unknown error';

            this.logger.error(
                e,
                'Error while retrieving ReplayGain tag information for file ${track.path}',
                'TrackFiller',
                'addReplayGainMetadataToTrackAsync',
            );
        }

        return track;
    }

    private getMimeType(filePath: string): string {
        return this.mimeTypes.getMimeTypeForFileExtension(this.fileAccess.getFileExtension(filePath));
    }

    private getHasLyrics(lyrics: string): number {
        if (!StringUtils.isNullOrWhiteSpace(lyrics)) {
            return 1;
        }

        return 0;
    }
}
