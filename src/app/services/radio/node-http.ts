import { Injectable } from '@angular/core';
import type * as http from 'http';

// Node's HTTP client is not subject to CORS and lets us send any header
@Injectable({ providedIn: 'root' })
export class NodeHttp {
    public getModule(protocol: string): typeof http {
        return window.require(protocol === 'https:' ? 'https' : 'http') as typeof http;
    }
}
