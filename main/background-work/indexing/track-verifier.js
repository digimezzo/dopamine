const DATE_MODIFIED_TOLERANCE_TICKS = 10000;

class TrackVerifier {
    constructor(fileAccess) {
        this.fileAccess = fileAccess;
    }

    isTrackOutOfDate(track) {
        if (track.fileSize === 0) {
            return true;
        }

        if (track.fileSize !== this.fileAccess.getFileSizeInBytes(track.path)) {
            return true;
        }

        const dateModifiedOnDisk = this.fileAccess.getDateModifiedInTicks(track.path);

        // .NET ticks are large enough to lose precision when represented as
        // JavaScript numbers. Treat differences of up to one millisecond as
        // rounding noise instead of re-indexing unchanged files.
        if (track.dateFileModified == null || dateModifiedOnDisk == null) {
            return track.dateFileModified !== dateModifiedOnDisk;
        }

        return Math.abs(track.dateFileModified - dateModifiedOnDisk) > DATE_MODIFIED_TOLERANCE_TICKS;
    }

    doesTrackNeedIndexing(track) {
        if (track.needsIndexing === undefined || track.needsIndexing === null) {
            return true;
        }

        if (Number.isNaN(track.needsIndexing)) {
            return true;
        }

        return track.needsIndexing === 1;
    }
}

exports.TrackVerifier = TrackVerifier;
