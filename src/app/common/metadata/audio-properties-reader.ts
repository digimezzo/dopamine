import { Injectable } from '@angular/core';
import { AudioProperties, readAudioProperties } from '../../../../main/metadata/music-metadata-adapter';

@Injectable()
export class AudioPropertiesReader {
    public async readAsync(path: string): Promise<AudioProperties> {
        return await readAudioProperties(path);
    }
}
