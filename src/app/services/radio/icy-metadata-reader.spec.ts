import * as http from 'http';
import { AddressInfo } from 'net';
import { Mock } from 'typemoq';
import { Logger } from '../../common/logger';
import { IcyMetadataReader } from './icy-metadata-reader';
import { NodeHttp } from './node-http';

describe('IcyMetadataReader', () => {
    let server: http.Server;
    let url: string;
    let reader: IcyMetadataReader;

    beforeEach(async () => {
        server = http.createServer((request, response) => {
            if (request.url === '/redirect') {
                response.writeHead(302, { location: '/stream' }).end();
            } else if (request.url === '/stream' && request.headers['icy-metadata'] === '1') {
                const metadata: Buffer = Buffer.alloc(32);
                metadata.write("StreamTitle='A - B';");
                response.writeHead(200, { 'icy-metaint': '4' });
                response.write(Buffer.concat([Buffer.from('aaaa'), Buffer.from([2]), metadata]));
            } else {
                response.writeHead(200).end('audio');
            }
        });
        await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
        url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

        const nodeHttp = { getModule: () => http } as NodeHttp;
        reader = new IcyMetadataReader(nodeHttp, Mock.ofType<Logger>().object);
    });

    afterEach(() => {
        reader.stop();
        server.closeAllConnections();
        server.close();
    });

    function nextTitleAsync(): Promise<string> {
        return new Promise((resolve) => {
            const subscription = reader.title$.subscribe((title) => {
                subscription.unsubscribe();
                resolve(title);
            });
        });
    }

    it.each(['/stream', '/redirect'])('should read the title of %s', async (path) => {
        const title = nextTitleAsync();

        reader.start(url + path);

        expect(await title).toEqual('A - B');
    });

    it('should clear the title when stopped', async () => {
        const title = nextTitleAsync();
        reader.start(url + '/stream');
        await title;
        const cleared = nextTitleAsync();

        reader.stop();

        expect(await cleared).toEqual('');
    });

    it('should not report a title for a stream without metadata', async () => {
        const titles: string[] = [];
        reader.title$.subscribe((title) => titles.push(title));

        reader.start(url + '/plain');
        await new Promise((resolve) => setTimeout(resolve, 200));

        expect(titles).toEqual([]);
    });
});
