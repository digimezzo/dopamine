import { Injectable } from '@angular/core';

import { UNSPLITTABLE_METADATA, joinUnsplittableNames } from '../../../../main/metadata/unsplittable-names';

export { UNSPLITTABLE_METADATA };

@Injectable()
export class MetadataPatcher {
    public joinUnsplittableMetadata(possiblySplitMetadata: string[] | undefined): string[] {
        if (possiblySplitMetadata === undefined) {
            return [];
        }

        if (possiblySplitMetadata.length <= 1) {
            return possiblySplitMetadata;
        }

        return joinUnsplittableNames(possiblySplitMetadata);
    }
}
