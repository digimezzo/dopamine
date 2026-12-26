const { DirectoryWalkResult } = require('./directory-walk-result');

class DirectoryWalker {
    constructor(fileAccess) {
        this.fileAccess = fileAccess;
    }
    async getFilesInDirectoryAsync(directoryPath, exclusions) {
        const filePaths = [];
        const errors = [];

        await this.recursivelyGetFilesInDirectoryAsync(directoryPath, filePaths, errors, exclusions);

        return new DirectoryWalkResult(filePaths, errors);
    }

    async recursivelyGetFilesInDirectoryAsync(directoryPath, filePaths, errors, exclusions) {
        if (exclusions?.isExcludedDirectory(directoryPath)) {
            return;
        }

        try {
            // Process the files found in the directory
            let filePathsInDirectory = [];

            try {
                filePathsInDirectory = await this.fileAccess.getFilesInDirectoryAsync(directoryPath, true, errors);
            } catch (e) {
                if (e instanceof Error) {
                    errors.push(e);
                }
            }

            if (filePathsInDirectory.length > 0) {
                for (const filePath of filePathsInDirectory) {
                    try {
                        filePaths.push(filePath);
                    } catch (e) {
                        if (e instanceof Error) {
                            errors.push(e);
                        }
                    }
                }
            }

            // Recurse into subdirectories in this directory
            let subdirectoryPathsInDirectory = [];

            try {
                subdirectoryPathsInDirectory = await this.fileAccess.getDirectoriesInDirectoryAsync(directoryPath, true, errors);
            } catch (e) {
                if (e instanceof Error) {
                    errors.push(e);
                }
            }

            if (subdirectoryPathsInDirectory.length > 0) {
                for (const subdirectoryPath of subdirectoryPathsInDirectory) {
                    try {
                        await this.recursivelyGetFilesInDirectoryAsync(subdirectoryPath, filePaths, errors, exclusions);
                    } catch (e) {
                        if (e instanceof Error) {
                            errors.push(e);
                        }
                    }
                }
            }
        } catch (e) {
            if (e instanceof Error) {
                errors.push(e);
            }
        }
    }
}

exports.DirectoryWalker = DirectoryWalker;
