const { readMetadata } = require('../../metadata/music-metadata-adapter');

class FileMetadataFactory {
    async create(path, includePicture = true, includeDuration = true) {
        return readMetadata(path, { skipCovers: !includePicture, duration: includeDuration });
    }
}

exports.FileMetadataFactory = FileMetadataFactory;
