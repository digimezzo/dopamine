import { Injectable } from '@angular/core';
import type { ClientRequest, IncomingMessage } from 'http';
import { ProductInformation } from '../../common/application/product-information';
import { Logger } from '../../common/logger';
import { NodeHttp } from './node-http';
import { RadioBrowserCountry, RadioBrowserSearch, RadioBrowserStation, RadioBrowserTag } from './radio-browser-station';

// Returns the names of all servers
const SERVER_LIST_URL = 'https://all.api.radio-browser.info/json/servers';
// For when the list cannot be retrieved
const FALLBACK_SERVERS: string[] = ['de1.api.radio-browser.info', 'fi1.api.radio-browser.info'];
const TIMEOUT_MILLISECONDS = 10000;
const MAXIMUM_SIZE_IN_BYTES = 5 * 1024 * 1024;
const DEFAULT_LIMIT = 100;

/**
 * Client of https://www.radio-browser.info, a community database of radio stations.
 */
@Injectable({ providedIn: 'root' })
export class RadioBrowserClient {
    private _servers: string[] | undefined;

    public constructor(
        private nodeHttp: NodeHttp,
        private logger: Logger,
    ) {}

    // The most popular stations first. Throws when no server answers.
    public async searchAsync(search: RadioBrowserSearch): Promise<RadioBrowserStation[]> {
        const parameters: URLSearchParams = new URLSearchParams({
            hidebroken: 'true',
            order: 'clickcount',
            reverse: 'true',
            offset: String(search.offset ?? 0),
            limit: String(search.limit ?? DEFAULT_LIMIT),
        });

        const filters: [string, string | number | undefined][] = [
            ['name', search.name],
            ['tag', search.tag],
            ['countrycode', search.countryCode],
            ['bitrateMin', search.minimumBitrate],
        ];

        for (const [key, value] of filters) {
            if (value != undefined && value !== '' && value !== 0) {
                parameters.set(key, String(value));
            }
        }

        return await this.getListAsync<RadioBrowserStation>(`/json/stations/search?${parameters.toString()}`);
    }

    public async getCountriesAsync(): Promise<RadioBrowserCountry[]> {
        return await this.getListAsync<RadioBrowserCountry>('/json/countries?hidebroken=true');
    }

    // The most used tags, which include the genres
    public async getTagsAsync(limit: number): Promise<RadioBrowserTag[]> {
        return await this.getListAsync<RadioBrowserTag>(
            `/json/tags?order=stationcount&reverse=true&hidebroken=true&limit=${String(limit)}`,
        );
    }

    // Tells Radio Browser that a station is played, which determines its popularity. Never throws.
    public async reportClickAsync(stationUuid: string): Promise<void> {
        try {
            await this.getFromAnyServerAsync(`/json/url/${encodeURIComponent(stationUuid)}`);
        } catch (e: unknown) {
            this.logger.error(e, `Could not report the click of station '${stationUuid}'`, 'RadioBrowserClient', 'reportClickAsync');
        }
    }

    private async getListAsync<T>(path: string): Promise<T[]> {
        const list: unknown = await this.getFromAnyServerAsync(path);

        if (!Array.isArray(list)) {
            throw new Error('Radio Browser did not return a list');
        }

        return list as T[];
    }

    private async getFromAnyServerAsync(path: string): Promise<unknown> {
        const servers: string[] = await this.getServersAsync();
        let lastError: unknown;

        for (const server of [...servers]) {
            try {
                return await this.getJsonAsync(`https://${server}${path}`);
            } catch (e: unknown) {
                lastError = e;
                this.logger.warn(`Radio Browser server '${server}' failed`, 'RadioBrowserClient', 'getFromAnyServerAsync');
                // Try this one last from now on
                this._servers = [...(this._servers ?? servers).filter((x) => x !== server), server];
            }
        }

        throw lastError;
    }

    // The servers in random order, to spread the load over them
    private async getServersAsync(): Promise<string[]> {
        if (this._servers != undefined) {
            return this._servers;
        }

        try {
            const list = (await this.getJsonAsync(SERVER_LIST_URL)) as { name?: string }[];
            // A server is listed once for each of its addresses
            const names: string[] = [...new Set(list.map((x) => x.name ?? ''))].filter((x) => x.endsWith('.api.radio-browser.info'));

            if (names.length > 0) {
                this._servers = this.shuffle(names);

                return this._servers;
            }
        } catch (e: unknown) {
            this.logger.error(e, 'Could not get the Radio Browser servers', 'RadioBrowserClient', 'getServersAsync');
        }

        // Not remembered, so that the list is requested again next time
        return this.shuffle(FALLBACK_SERVERS);
    }

    private shuffle(servers: string[]): string[] {
        return servers
            .map((server) => ({ server, order: Math.random() }))
            .sort((a, b) => a.order - b.order)
            .map((x) => x.server);
    }

    private getJsonAsync(url: string): Promise<unknown> {
        return new Promise((resolve, reject) => {
            const userAgent: string = `${ProductInformation.applicationName}/${ProductInformation.applicationVersion}`;
            const request: ClientRequest = this.nodeHttp
                .getModule(new URL(url).protocol)
                .get(url, { headers: { 'User-Agent': userAgent } }, (response: IncomingMessage) => {
                    const chunks: Buffer[] = [];
                    let size: number = 0;

                    if (response.statusCode !== 200) {
                        request.destroy(new Error(`Status ${String(response.statusCode)} for '${url}'`));
                        return;
                    }

                    response.on('data', (chunk: Buffer) => {
                        size += chunk.length;
                        chunks.push(chunk);

                        if (size > MAXIMUM_SIZE_IN_BYTES) {
                            request.destroy(new Error('Response is too large'));
                        }
                    });
                    response.on('error', reject);
                    response.on('end', () => {
                        try {
                            resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
                        } catch (e: unknown) {
                            reject(e as Error);
                        }
                    });
                });

            // Covers the whole request, also a server which keeps sending very slowly
            const timeout = setTimeout(() => request.destroy(new Error('Timed out')), TIMEOUT_MILLISECONDS);
            request.on('error', reject);
            request.on('close', () => {
                clearTimeout(timeout);
                // Has no effect when already resolved
                reject(new Error(`Connection closed for '${url}'`));
            });
        });
    }
}
