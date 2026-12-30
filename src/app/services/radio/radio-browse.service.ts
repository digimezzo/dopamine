import { Injectable } from '@angular/core';
import { RadioStation } from '../../data/entities/radio-station';
import { RadioBrowserClient } from './radio-browser-client';
import { RadioStationService } from './radio-station.service';
import { RadioBrowserCountry, RadioBrowserSearch, RadioBrowserStation, RadioBrowserTag } from './radio-browser-station';

const PAGE_SIZE = 50;
const NUMBER_OF_GENRES = 100;

export interface RadioCountry {
    code: string;
    name: string;
}

export interface RadioBrowsePage {
    stations: RadioStation[];
    hasMore: boolean;
}

export type RadioBrowseFilter = Pick<RadioBrowserSearch, 'name' | 'tag' | 'countryCode' | 'minimumBitrate'>;

/**
 * Finds stations in Radio Browser, as stations which can be played and saved.
 */
@Injectable({ providedIn: 'root' })
export class RadioBrowseService {
    public constructor(
        private client: RadioBrowserClient,
        private radioStationService: RadioStationService,
    ) {}

    public async searchAsync(filter: RadioBrowseFilter, page: number): Promise<RadioBrowsePage> {
        const results: RadioBrowserStation[] = await this.client.searchAsync({ ...filter, offset: page * PAGE_SIZE, limit: PAGE_SIZE });

        const stations: RadioStation[] = results.filter((x) => !this.isNotAllowed(x)).map((x) => this.toStation(x));
        this.radioStationService.addMissingImages(stations);

        return {
            stations,
            hasMore: results.length === PAGE_SIZE,
        };
    }

    public async getCountriesAsync(): Promise<RadioCountry[]> {
        const countries: RadioBrowserCountry[] = await this.client.getCountriesAsync();

        return countries
            .filter((x) => x.iso_3166_1 !== '' && x.name !== '')
            .map((x) => ({ code: x.iso_3166_1, name: x.name }))
            .sort((a, b) => a.name.localeCompare(b.name));
    }

    public async getGenresAsync(): Promise<string[]> {
        const tags: RadioBrowserTag[] = await this.client.getTagsAsync(NUMBER_OF_GENRES);

        return tags.map((x) => x.name).sort((a, b) => a.localeCompare(b));
    }

    // The terms of SomaFM don't permit third party clients
    private isNotAllowed(result: RadioBrowserStation): boolean {
        return [result.url, result.url_resolved, result.homepage].some((x) => /^https?:\/\/([^/?#]*\.)?somafm\.com([:/?#]|$)/i.test(x));
    }

    private toStation(result: RadioBrowserStation): RadioStation {
        // A playlist is resolved again at play time. Other URLs may be pages which only Radio Browser understands.
        const isPlaylist: boolean = /\.(pls|m3u)($|\?)/i.test(result.url);
        const station: RadioStation = new RadioStation(
            result.name.trim(),
            isPlaylist ? result.url : result.url_resolved !== '' ? result.url_resolved : result.url,
        );
        station.radioBrowserUuid = result.stationuuid;
        station.genre = result.tags.split(',').join(', ');
        station.country = result.countrycode;
        station.codec = result.codec;
        station.bitrate = result.bitrate;
        station.homepageUrl = result.homepage;
        station.imageUrl = result.favicon ?? '';

        return station;
    }
}
