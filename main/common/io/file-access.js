"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FileAccess = void 0;
const fs = require("fs-extra");
const path = require("path");
class FileAccess {
    combinePath(pathPieces) {
        if (pathPieces.length === 0) {
            return '';
        }
        return path.join(...pathPieces);
    }
    pathExists(pathToCheck) {
        return fs.existsSync(pathToCheck);
    }
    getFileContentAsString(filePath) {
        return fs.readFileSync(filePath, 'utf-8');
    }
    writeToFile(filePath, textToWrite) {
        fs.writeFileSync(filePath, textToWrite, 'utf-8');
    }
    renameFileOrDirectory(oldPath, newPath) {
        fs.renameSync(oldPath, newPath);
    }
}
exports.FileAccess = FileAccess;
//# sourceMappingURL=file-access.js.map