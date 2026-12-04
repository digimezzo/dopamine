const { TagLibFileMetadata } = require('./tag-lib-file-metadata');

class FileMetadataFactory {
    create(path, includePicture = true) {
        return new TagLibFileMetadata(path, includePicture);
    }
}

exports.FileMetadataFactory = FileMetadataFactory;
