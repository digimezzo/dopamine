const path = require('path');

class FolderExclusions {
    constructor(excludedPaths = [], ignoreCase = process.platform === 'win32') {
        this.ignoreCase = ignoreCase;
        this.excludedPaths = new Set(excludedPaths.map((x) => this.#normalize(x)));
    }

    get isEmpty() {
        return this.excludedPaths.size === 0;
    }

    isExcludedDirectory(directoryPath) {
        return !this.isEmpty && this.excludedPaths.has(this.#normalize(directoryPath));
    }

    isInExcludedDirectory(filePath) {
        if (this.isEmpty) {
            return false;
        }

        let current = this.#normalize(filePath);
        let parent = path.dirname(current);

        while (parent !== current) {
            if (this.excludedPaths.has(parent)) {
                return true;
            }

            current = parent;
            parent = path.dirname(current);
        }

        return false;
    }

    #normalize(pathToNormalize) {
        const resolved = path.resolve(pathToNormalize);

        return this.ignoreCase ? resolved.toLowerCase() : resolved;
    }
}

exports.FolderExclusions = FolderExclusions;
