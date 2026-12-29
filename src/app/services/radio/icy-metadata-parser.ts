/**
 * Takes the song titles out of a stream with ICY metadata. After every "interval" bytes of audio
 * comes one length byte, followed by 16 times that many bytes of metadata.
 */
export class IcyMetadataParser {
    private audioBytesLeft: number;
    private metadata: Uint8Array | undefined;
    private metadataPosition: number = 0;

    public constructor(private interval: number) {
        this.audioBytesLeft = interval;
    }

    // Returns the titles which were completed by this chunk. Chunks can be split anywhere.
    public parse(chunk: Uint8Array): string[] {
        const titles: string[] = [];
        let position: number = 0;

        while (position < chunk.length) {
            if (this.audioBytesLeft > 0) {
                const skipped: number = Math.min(this.audioBytesLeft, chunk.length - position);
                this.audioBytesLeft -= skipped;
                position += skipped;
            } else if (this.metadata == undefined) {
                const length: number = chunk[position++] * 16;

                // A length of zero means that the title has not changed
                if (length === 0) {
                    this.audioBytesLeft = this.interval;
                } else {
                    this.metadata = new Uint8Array(length);
                    this.metadataPosition = 0;
                }
            } else {
                const part: Uint8Array = chunk.subarray(position, position + this.metadata.length - this.metadataPosition);
                this.metadata.set(part, this.metadataPosition);
                this.metadataPosition += part.length;
                position += part.length;

                if (this.metadataPosition === this.metadata.length) {
                    const title: string | undefined = this.getTitle(this.metadata);

                    if (title != undefined) {
                        titles.push(title);
                    }

                    this.metadata = undefined;
                    this.audioBytesLeft = this.interval;
                }
            }
        }

        return titles;
    }

    private getTitle(metadata: Uint8Array): string | undefined {
        const text: string = this.decode(metadata).replace(/\0+$/, '');

        // The title itself can contain quotes and semicolons, so it ends where the next field starts
        return /StreamTitle='([\s\S]*?)';(?=\w+=|$)/.exec(text)?.[1].trim();
    }

    // The encoding is not specified. Most stations use UTF-8, older ones Latin-1.
    private decode(bytes: Uint8Array): string {
        try {
            return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
        } catch {
            return new TextDecoder('windows-1252').decode(bytes);
        }
    }
}
