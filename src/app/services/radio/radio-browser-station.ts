// A station as Radio Browser returns it, limited to the fields which are used
export interface RadioBrowserStation {
    stationuuid: string;
    name: string;
    // The URL as submitted, which can be a playlist
    url: string;
    // The stream which Radio Browser found behind that URL
    url_resolved: string;
    tags: string;
    countrycode: string;
    codec: string;
    bitrate: number;
    homepage: string;
    // The URL of the logo, often empty
    favicon: string;
}

export interface RadioBrowserSearch {
    name?: string;
    tag?: string;
    countryCode?: string;
    minimumBitrate?: number;
    offset?: number;
    limit?: number;
}

export interface RadioBrowserCountry {
    name: string;
    iso_3166_1: string;
}

export interface RadioBrowserTag {
    name: string;
}
