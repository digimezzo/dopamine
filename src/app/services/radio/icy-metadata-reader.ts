import { Injectable } from '@angular/core';
import type { ClientRequest, IncomingMessage } from 'http';
import { Observable, Subject } from 'rxjs';
import { Logger } from '../../common/logger';
import { IcyMetadataParser } from './icy-metadata-parser';
import { NodeHttp } from './node-http';

const TIMEOUT_MILLISECONDS = 30000;
const MAXIMUM_REDIRECTS = 5;

/**
 * Reads the song titles of a stream over its own connection, so that playback never depends on it.
 */
@Injectable({ providedIn: 'root' })
export class IcyMetadataReader {
    private readonly _title: Subject<string> = new Subject();
    private _request: ClientRequest | undefined;
    private _currentTitle: string = '';

    public constructor(
        private nodeHttp: NodeHttp,
        private logger: Logger,
    ) {}

    // Emits each new title, and an empty string when the title is no longer known
    public readonly title$: Observable<string> = this._title.asObservable();

    public start(streamUrl: string): void {
        this.stop();
        this.connect(streamUrl, 0);
    }

    public stop(): void {
        const request: ClientRequest | undefined = this._request;
        this._request = undefined;
        request?.destroy();
        this.setTitle('');
    }

    private connect(streamUrl: string, redirects: number): void {
        try {
            const url: URL = new URL(streamUrl);
            const request: ClientRequest = this.nodeHttp
                .getModule(url.protocol)
                .get(url, { headers: { 'Icy-MetaData': '1', 'User-Agent': 'Dopamine' } });
            this._request = request;

            request.on('response', (response: IncomingMessage) => this.handleResponse(request, response, url, redirects));
            request.on('error', (e: Error) => this.fail(request, e));
            request.setTimeout(TIMEOUT_MILLISECONDS, () => request.destroy(new Error('Timed out')));
        } catch (e: unknown) {
            this.logger.error(e, `Could not read titles of '${streamUrl}'`, 'IcyMetadataReader', 'connect');
        }
    }

    private handleResponse(request: ClientRequest, response: IncomingMessage, url: URL, redirects: number): void {
        if (request !== this._request) {
            return;
        }

        const status: number = response.statusCode ?? 0;
        const location: string | undefined = response.headers.location;

        if (status >= 300 && status < 400 && location !== undefined && redirects < MAXIMUM_REDIRECTS) {
            request.destroy();
            this.connect(new URL(location, url).href, redirects + 1);
            return;
        }

        const interval: number = Number(response.headers['icy-metaint']);

        // Without metadata there is no reason to keep downloading
        if (status !== 200 || !Number.isInteger(interval) || interval <= 0) {
            this._request = undefined;
            request.destroy();
            return;
        }

        const parser: IcyMetadataParser = new IcyMetadataParser(interval);

        response.on('data', (chunk: Uint8Array) => {
            if (request === this._request) {
                parser.parse(chunk).forEach((title) => this.setTitle(title));
            }
        });
        response.on('error', (e: Error) => this.fail(request, e));
        response.on('close', () => this.fail(request, new Error('Connection closed')));
    }

    // A request which was replaced or stopped has nothing to report
    private fail(request: ClientRequest, e: Error): void {
        if (request !== this._request) {
            return;
        }

        this._request = undefined;
        this.logger.error(e, 'Stopped reading titles', 'IcyMetadataReader', 'fail');
        this.setTitle('');
    }

    private setTitle(title: string): void {
        if (title !== this._currentTitle) {
            this._currentTitle = title;
            this._title.next(title);
        }
    }
}
