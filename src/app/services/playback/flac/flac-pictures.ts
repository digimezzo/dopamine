import * as fs from 'fs-extra';
import { needsFrameHeaderRepair, repairFrameHeaders } from './flac-frame-headers';

const PADDING_BLOCK = 1;
const PICTURE_BLOCK = 6;
const BLOCK_HEADER_SIZE = 4;
const MAX_BLOCK_SIZE = 0x1000000;

// Enough for everything in a picture block which comes before the image data
const PICTURE_INFO_SIZE = 1024;

// Chromium accepts a few more types. Files with other types are played from memory, which is harmless.
const SUPPORTED_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png'];

// Chromium refuses to play FLAC files which have an invalid picture, and stops early in files whose frame headers
// are incomplete. If needed, this returns a repaired copy of the file. Returns undefined if the file is fine.
export async function readPlayableFlacAsync(filePath: string): Promise<Buffer | undefined> {
    const { picturePositions, audioPosition, repairFrames } = await inspectAsync(filePath);

    if (picturePositions.length === 0 && !repairFrames) {
        return undefined;
    }

    const data: Buffer = await fs.readFile(filePath);

    for (const position of picturePositions) {
        // The highest bit tells if this is the last metadata block
        data[position] = (data[position] & 0x80) | PADDING_BLOCK;
    }

    if (repairFrames) {
        // STREAMINFO is always the first block: 20 bits sample rate, 3 bits channels, 5 bits depth
        const streamInfo: number = data.readUInt32BE(18);
        const isRepaired: boolean = repairFrameHeaders(data, audioPosition, streamInfo >>> 12, ((streamInfo >>> 4) & 0x1f) + 1);

        if (!isRepaired && picturePositions.length === 0) {
            return undefined;
        }
    }

    return data;
}

interface FlacInspection {
    picturePositions: number[];
    audioPosition: number;
    repairFrames: boolean;
}

// Only reads the block headers, picture info and first frame header, because this is done for each FLAC file which is played.
async function inspectAsync(filePath: string): Promise<FlacInspection> {
    const positions: number[] = [];
    let audioPosition: number = 0;
    let repairFrames: boolean = false;
    const file: number = await fs.open(filePath, 'r');

    const readAsync = async (position: number, length: number): Promise<Buffer> => {
        const { buffer, bytesRead } = await fs.read(file, Buffer.alloc(length), 0, length, position);

        return buffer.subarray(0, bytesRead);
    };

    try {
        if ((await readAsync(0, 4)).toString('latin1') !== 'fLaC') {
            return { picturePositions: positions, audioPosition, repairFrames };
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

        if (isLastBlock) {
            audioPosition = position;
            repairFrames = needsFrameHeaderRepair(await readAsync(position, 4));
        }
    } finally {
        await fs.close(file);
    }

    return { picturePositions: positions, audioPosition, repairFrames };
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
