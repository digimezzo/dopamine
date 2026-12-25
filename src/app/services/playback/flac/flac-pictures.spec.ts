import * as fs from 'fs-extra';
import * as os from 'os';
import * as path from 'path';
import { readFlacWithoutInvalidPicturesAsync } from './flac-pictures';

describe('readFlacWithoutInvalidPicturesAsync', () => {
    const image: Buffer = Buffer.from('image');
    const audio: Buffer = Buffer.from('audio');
    const streamInfo: Buffer = block(0, Buffer.alloc(34));
    let folder: string;

    beforeEach(() => {
        folder = fs.mkdtempSync(path.join(os.tmpdir(), 'dopamine-flac-'));
    });

    afterEach(() => {
        fs.removeSync(folder);
    });

    function uint32(value: number): Buffer {
        const buffer: Buffer = Buffer.alloc(4);
        buffer.writeUInt32BE(value);

        return buffer;
    }

    function block(type: number, data: Buffer): Buffer {
        const header: Buffer = uint32(data.length % 0x1000000);
        header[0] = type;

        return Buffer.concat([header, data]);
    }

    function picture(mimeType: string, data: Buffer = image, pictureType: number = 3, imageSize: number = data.length): Buffer {
        const description: Buffer = Buffer.from('Cover');

        return Buffer.concat([
            uint32(pictureType),
            uint32(mimeType.length),
            Buffer.from(mimeType),
            uint32(description.length),
            description,
            Buffer.alloc(16),
            uint32(imageSize),
            data,
        ]);
    }

    async function readAsync(...parts: Buffer[]): Promise<Buffer | undefined> {
        const filePath: string = path.join(folder, 'a.flac');
        fs.writeFileSync(filePath, Buffer.concat(parts));

        return readFlacWithoutInvalidPicturesAsync(filePath);
    }

    const signature: Buffer = Buffer.from('fLaC');

    it.each(['image/jpeg', 'image/jpg', 'image/png'])('should return undefined if the picture is valid: %s', async (mimeType: string) => {
        expect(await readAsync(signature, streamInfo, block(0x86, picture(mimeType)), audio)).toBeUndefined();
    });

    it.each([
        ['no MIME type', picture('')],
        ['an unknown MIME type', picture('image/unknown')],
        ['no image', picture('image/jpeg', Buffer.alloc(0))],
        ['an invalid picture type', picture('image/jpeg', image, 21)],
        ['an invalid image size', picture('image/jpeg', image, 3, 100)],
        ['an empty block', Buffer.alloc(0)],
        ['an invalid MIME type length', Buffer.alloc(40, 0xff)],
    ])('should turn a picture into padding if it has %s', async (_: string, invalidPicture: Buffer) => {
        const comment: Buffer = block(4, Buffer.from('comment'));

        expect(await readAsync(signature, streamInfo, block(6, invalidPicture), comment, block(0x86, invalidPicture), audio)).toEqual(
            Buffer.concat([signature, streamInfo, block(1, invalidPicture), comment, block(0x81, invalidPicture), audio]),
        );
    });

    it('should skip images which are too large for a block', async () => {
        const largePicture: Buffer = block(6, picture('image/jpeg', Buffer.alloc(0x1000000 + 10)));
        const invalidPicture: Buffer = picture('');

        expect(await readAsync(signature, streamInfo, largePicture, block(0x84, Buffer.alloc(0)), audio)).toBeUndefined();
        expect(
            (await readAsync(signature, streamInfo, largePicture, block(0x86, invalidPicture), audio))?.equals(
                Buffer.concat([signature, streamInfo, largePicture, block(0x81, invalidPicture), audio]),
            ),
        ).toBeTruthy();
    });

    it('should return undefined if the file is cut off or is not a FLAC file', async () => {
        expect(await readAsync(signature, streamInfo)).toBeUndefined();
        expect(await readAsync(Buffer.from('OggS'), block(0x86, picture('')))).toBeUndefined();
        expect(await readAsync()).toBeUndefined();
    });
});
