const { UNSPLITTABLE_METADATA, joinUnsplittableNames } = require('../../metadata/unsplittable-names');

class MetadataPatcher {
    joinUnsplittableMetadata(possiblySplitMetadata) {
        if (possiblySplitMetadata === undefined) {
            return [];
        }

        if (possiblySplitMetadata.length <= 1) {
            return possiblySplitMetadata;
        }

        return joinUnsplittableNames(possiblySplitMetadata);
    }
}

exports.MetadataPatcher = MetadataPatcher;
exports.UNSPLITTABLE_METADATA = UNSPLITTABLE_METADATA;
