import * as fs from 'fs-extra';
import * as path from 'path';

export class FileAccess {
    public combinePath(pathPieces: string[]): string {
        if (pathPieces.length === 0) {
            return '';
        }

        return path.join(...pathPieces);
    }

    public pathExists(pathToCheck: string): boolean {
        return fs.existsSync(pathToCheck);
    }

    public getFileContentAsString(filePath: string): string {
        return fs.readFileSync(filePath, 'utf-8');
    }

    public writeToFile(filePath: string, textToWrite: string): void {
        fs.writeFileSync(filePath, textToWrite, 'utf-8');
    }

    public renameFileOrDirectory(oldPath: string, newPath: string): void {
        fs.renameSync(oldPath, newPath);
    }
}
