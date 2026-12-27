export interface OnlineSimilarArtist {
    name: string;
}

// Artist information as returned by a download provider, independent of the service it came from.
export interface OnlineArtist {
    name: string;
    url: string;
    musicBrainzId: string;
    biography: string;
    similarArtists: OnlineSimilarArtist[];
}
