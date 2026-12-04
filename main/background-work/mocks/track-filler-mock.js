class TrackFillerMock {
    concurrency = 1;
    addFileMetadataToTrackCalls = [];
    addFileMetadataToTrackReturnValues = {};

    addFileMetadataToTrack(track, fillOnlyEssentialMetadata) {
        this.addFileMetadataToTrackCalls.push(`${track.path};${fillOnlyEssentialMetadata}`);
        return this.addFileMetadataToTrackReturnValues[`${track.path};${fillOnlyEssentialMetadata}`];
    }
}

exports.TrackFillerMock = TrackFillerMock;
