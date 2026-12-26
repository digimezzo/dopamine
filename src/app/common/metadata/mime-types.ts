import { Injectable } from '@angular/core';
import { FileFormats } from '../application/file-formats';

@Injectable()
export class MimeTypes {
    public getMimeTypeForFileExtension(fileExtension: string): string {
        switch (fileExtension.toLowerCase()) {
            case FileFormats.mp3:
                return 'audio/mpeg';
            case FileFormats.flac:
                return 'audio/flac';
            case FileFormats.ogg:
            case FileFormats.oga:
                return 'audio/ogg';
            case FileFormats.m4a:
            case FileFormats.m4r:
                return 'audio/m4a';
            case FileFormats.opus:
                return 'audio/ogg';
            case FileFormats.wav:
                return 'audio/wav';
            case FileFormats.caf:
                return 'audio/x-caf';
            case FileFormats.aac:
                return 'audio/aac';
            case FileFormats.mid:
            case FileFormats.midi:
                return 'audio/midi';
            case FileFormats.aif:
            case FileFormats.aiff:
            case FileFormats.aifc:
                return 'audio/x-aiff';
            default:
                return '';
        }
    }
}
