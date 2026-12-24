import * as fs from 'fs-extra';

const PADDING_BLOCK = 1;
const PICTURE_BLOCK = 6;
const BLOCK_HEADER_SIZE = 4;
const MAX_BLOCK_SIZE = 0x1000000;

// Enough for everything in a picture block which comes before the image data
const PICTURE_INFO_SIZE = 1024;

// Chromium accepts a few more types. Files with other types are played from memory, which is harmless.
const SUPPORTED_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png'];

// Chromium refuses to play FLAC files which have an invalid picture. If there is one, this returns the
// contents of the file with that picture turned into padding. Returns undefined if the file is fine.
export async function readFlacWithoutInvalidPicturesAsync(filePath: string): Promise<Buffer | undefined> {
    const positions: number[] = await findInvalidPicturesAsync(filePath);

    if (positions.length === 0) {
        return undefined;
    }

    const data: Buffer = await fs.readFile(filePath);

    for (const position of positions) {
        // The highest bit tells if this is the last metadata block
        data[position] = (data[position] & 0x80) | PADDING_BLOCK;
    }

    return data;
}

// Only reads the block headers and picture info, because this is done for each FLAC file which is played.
async function findInvalidPicturesAsync(filePath: string): Promise<number[]> {
    const positions: number[] = [];
    const file: number = await fs.open(filePath, 'r');

    const readAsync = async (position: number, length: number): Promise<Buffer> => {
        const { buffer, bytesRead } = await fs.read(file, Buffer.alloc(length), 0, length, position);

        return buffer.subarray(0, bytesRead);
    };

    try {
        if ((await readAsync(0, 4)).toString('latin1') !== 'fLaC') {
            return [];
        }

        let position: number = 4;
        let isLastBlock: boolean = false;

        while (!isLastBlock) {
            const header: Buffer = await readAsync(position, BLOCK_HEADER_SIZE);

            if (header.length < BLOCK_HEADER_SIZE) {
                break;
            }

            const blockSize: number = header.readUIntBE(1, 3);
            let excessSize: number = 0;

            if ((header[0] & 0x7f) === PICTURE_BLOCK) {
                const pictureInfo: Buffer = await readAsync(position + BLOCK_HEADER_SIZE, Math.min(blockSize, PICTURE_INFO_SIZE));
                const pictureExcessSize: number | undefined = getExcessSize(pictureInfo, blockSize);

                if (pictureExcessSize == undefined) {
                    positions.push(position);
                } else {
                    excessSize = pictureExcessSize;
                }
            }

            isLastBlock = (header[0] & 0x80) !== 0;
            position += BLOCK_HEADER_SIZE + blockSize + excessSize;
        }
    } finally {
        await fs.close(file);
    }

    return positions;
}

// Images of 16 MB and more don't fit in a block. Some programs write them anyway, and Chromium supports that.
// Returns how many bytes the image continues after the block (normally 0), or undefined if the picture is invalid.
function getExcessSize(pictureInfo: Buffer, blockSize: number): number | undefined {
    const mimeTypeEnd: number = pictureInfo.length < 8 ? Infinity : 8 + pictureInfo.readUInt32BE(4);

    if (mimeTypeEnd + 4 > pictureInfo.length) {
        return undefined;
    }

    // The description is followed by the width, height, color depth and number of colors
    const imageSizePosition: number = mimeTypeEnd + 4 + pictureInfo.readUInt32BE(mimeTypeEnd) + 16;

    if (imageSizePosition + 4 > pictureInfo.length) {
        return undefined;
    }

    const pictureType: number = pictureInfo.readUInt32BE(0);
    const mimeType: string = pictureInfo.toString('latin1', 8, mimeTypeEnd);
    const imageSize: number = pictureInfo.readUInt32BE(imageSizePosition);
    const imageSizeInBlock: number = blockSize - imageSizePosition - 4;

    if (
        pictureType > 20 ||
        !SUPPORTED_MIME_TYPES.includes(mimeType) ||
        imageSize === 0 ||
        imageSize % MAX_BLOCK_SIZE !== imageSizeInBlock
    ) {
        return undefined;
    }

    return imageSize - imageSizeInBlock;
}
