import { IcyMetadataParser } from './icy-metadata-parser';

describe('IcyMetadataParser', () => {
    function block(metadata: string, encoding: BufferEncoding = 'utf8'): Buffer {
        const bytes: Buffer = Buffer.from(metadata, encoding);
        const length: number = Math.ceil(bytes.length / 16);
        const padded: Buffer = Buffer.alloc(length * 16);
        bytes.copy(padded);

        return Buffer.concat([Buffer.from('aaaa'), Buffer.from([length]), padded]);
    }

    it('should read titles from chunks which are split anywhere', () => {
        const parser = new IcyMetadataParser(4);
        const stream: Buffer = Buffer.concat([block("StreamTitle='A - B';"), block(''), block("StreamTitle='C - D';")]);

        const titles: string[] = [...stream].flatMap((byte) => parser.parse(Uint8Array.of(byte)));

        expect(titles).toEqual(['A - B', 'C - D']);
    });

    it('should keep quotes and semicolons in a title', () => {
        const titles = new IcyMetadataParser(4).parse(block("StreamTitle='Guns N' Roses - Don't; Cry';StreamUrl='';"));

        expect(titles).toEqual(["Guns N' Roses - Don't; Cry"]);
    });

    it.each(['utf8', 'latin1'] as BufferEncoding[])('should decode %s', (encoding) => {
        const titles = new IcyMetadataParser(4).parse(block("StreamTitle='Beyoncé';", encoding));

        expect(titles).toEqual(['Beyoncé']);
    });

    it('should ignore metadata without a title', () => {
        expect(new IcyMetadataParser(4).parse(block("StreamUrl='x';"))).toEqual([]);
    });
});
