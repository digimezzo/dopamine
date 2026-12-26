class FolderRepositoryMock {
    getFoldersCalls = 0;
    getFoldersReturnValues = [];
    getExcludedFoldersReturnValues = [];

    getFolders() {
        this.getFoldersCalls++;
        return this.getFoldersReturnValues;
    }

    getExcludedFolders() {
        return this.getExcludedFoldersReturnValues;
    }
}

exports.FolderRepositoryMock = FolderRepositoryMock;
