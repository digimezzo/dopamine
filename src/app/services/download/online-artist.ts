export interface OnlineSimilarArtist {
    name: string;
    url: string;
    // Empty when the provider doesn't have it
    musicBrainzId: string;
    // Display name of the service this came from
    source: string;
}

// Artist information as returned by a download provider, independent of the service it came from.
export interface OnlineArtist {
    name: string;
    url: string;
    musicBrainzId: string;
    biography: string;
    source: string;
}
