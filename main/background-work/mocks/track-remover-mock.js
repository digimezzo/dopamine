class TrackRemoverMock {
    removeTracksThatDoNoNotBelongToFoldersAsyncCalls = [];
    removeTracksThatAreNotFoundOnDiskAsyncCalls = [];
    removeFolderTracksForInexistingTracksAsyncCalls = [];
    removeTracksInExcludedFoldersAsyncCalls = [];

    async removeTracksThatDoNoNotBelongToFoldersAsync() {
        this.removeTracksThatDoNoNotBelongToFoldersAsyncCalls.push({});
    }

    async removeTracksThatAreNotFoundOnDiskAsync() {
        this.removeTracksThatAreNotFoundOnDiskAsyncCalls.push({});
    }

    async removeTracksInExcludedFoldersAsync() {
        this.removeTracksInExcludedFoldersAsyncCalls.push({});
    }

    async removeFolderTracksForInexistingTracksAsync() {
        this.removeFolderTracksForInexistingTracksAsyncCalls.push({});
    }
}

exports.TrackRemoverMock = TrackRemoverMock;
