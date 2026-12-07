const { MimeTypes } = require('./mime-types');
const { StringUtils } = require('../common/utils/string-utils');
const { FileAccess } = require('../common/io/file-access');
const { performance } = require('perf_hooks');

class TrackFiller {
    constructor(fileMetadataFactory, albumKeyGenerator, trackFieldCreator, metadataPatcher, mimeTypes, fileAccess, dateTime, logger) {
        this.fileMetadataFactory = fileMetadataFactory;
        this.albumKeyGenerator = albumKeyGenerator;
        this.trackFieldCreator = trackFieldCreator;
        this.metadataPatcher = metadataPatcher;
        this.mimeTypes = mimeTypes;
        this.fileAccess = fileAccess;
        this.dateTime = dateTime;
        this.logger = logger;
    }

    addFileMetadataToTrack(track, fillOnlyEssentialMetadata) {
        const started = performance.now();
        try {
            const fileMetadata = this.fileMetadataFactory.create(track.path, false);

            track.artists = this.trackFieldCreator.createMultiTextField(
                this.metadataPatcher.joinUnsplittableMetadata(fileMetadata.artists),
            );

            const fileRating = this.trackFieldCreator.createNumberField(fileMetadata.rating);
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
            track.replayGainTrackGain = this.trackFieldCreator.createNumberField(fileMetadata.replayGainTrackGain);
            track.replayGainTrackPeak = this.trackFieldCreator.createNumberField(fileMetadata.replayGainTrackPeak);
            track.replayGainAlbumGain = this.trackFieldCreator.createNumberField(fileMetadata.replayGainAlbumGain);
            track.replayGainAlbumPeak = this.trackFieldCreator.createNumberField(fileMetadata.replayGainAlbumPeak);
            track.genres = this.trackFieldCreator.createMultiTextField(this.metadataPatcher.joinUnsplittableMetadata(fileMetadata.genres));
            track.albumTitle = this.trackFieldCreator.createTextField(fileMetadata.album);
            track.albumArtists = this.trackFieldCreator.createMultiTextField(
                this.metadataPatcher.joinUnsplittableMetadata(fileMetadata.albumArtists),
            );
            track.mimeType = this.#getMimeType(track.path);
            track.bitRate = this.trackFieldCreator.createNumberField(fileMetadata.bitRate);
            track.sampleRate = this.trackFieldCreator.createNumberField(fileMetadata.sampleRate);
            track.trackCount = this.trackFieldCreator.createNumberField(fileMetadata.trackCount);
            track.discNumber = this.trackFieldCreator.createNumberField(fileMetadata.discNumber);
            track.discCount = this.trackFieldCreator.createNumberField(fileMetadata.discCount);
            track.year = this.trackFieldCreator.createNumberField(fileMetadata.year);
            track.hasLyrics = this.#getHasLyrics(fileMetadata.lyrics);
            track.composers = this.trackFieldCreator.createMultiTextField(
                this.metadataPatcher.joinUnsplittableMetadata(fileMetadata.composers),
            );
            track.conductor = this.trackFieldCreator.createTextField(fileMetadata.conductor);
            track.beatsPerMinute = this.trackFieldCreator.createNumberField(fileMetadata.beatsPerMinute);

            // Tag fields are already parsed above, so they are always filled. Only the extra file system
            // calls are skipped when only essential metadata is requested.
            if (!fillOnlyEssentialMetadata) {
                const dateNowTicks = this.dateTime.convertDateToTicks(new Date());

                track.dateAdded = dateNowTicks;
                track.dateFileCreated = this.fileAccess.getDateCreatedInTicks(track.path);
                track.dateLastSynced = dateNowTicks;
                track.dateFileModified = this.fileAccess.getDateModifiedInTicks(track.path);
            }

            track.needsIndexing = 0;
            track.needsAlbumArtworkIndexing = 1;
            track.indexingSuccess = 1;
            track.indexingFailureReason = '';
        } catch (e) {
            track.indexingSuccess = 0;
            track.indexingFailureReason = e instanceof Error ? e.message : 'Unknown error';

            this.logger.error(
                e,
                `Error while retrieving tag information for file ${track.path}`,
                'TrackFiller',
                'addFileMetadataToTrackAsync',
            );
        } finally {
            track.indexingDurationMilliseconds = performance.now() - started;
        }

        return track;
    }

    addReplayGainMetadataToTrack(track) {
        try {
            const fileMetadata = this.fileMetadataFactory.create(track.path, false);

            track.replayGainTrackGain = this.trackFieldCreator.createNumberField(fileMetadata.replayGainTrackGain);
            track.replayGainTrackPeak = this.trackFieldCreator.createNumberField(fileMetadata.replayGainTrackPeak);
            track.replayGainAlbumGain = this.trackFieldCreator.createNumberField(fileMetadata.replayGainAlbumGain);
            track.replayGainAlbumPeak = this.trackFieldCreator.createNumberField(fileMetadata.replayGainAlbumPeak);

            track.indexingSuccess = 1;
            track.indexingFailureReason = '';
        } catch (e) {
            track.indexingSuccess = 0;
            track.indexingFailureReason = e instanceof Error ? e.message : 'Unknown error';

            this.logger.error(
                e,
                `Error while retrieving ReplayGain information for file ${track.path}`,
                'TrackFiller',
                'addReplayGainMetadataToTrack',
            );
        }

        return track;
    }

    #getMimeType(filePath) {
        return this.mimeTypes.getMimeTypeForFileExtension(this.fileAccess.getFileExtension(filePath));
    }

    #getHasLyrics(lyrics) {
        if (!StringUtils.isNullOrWhiteSpace(lyrics)) {
            return 1;
        }

        return 0;
    }
}

exports.TrackFiller = TrackFiller;
