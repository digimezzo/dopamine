import { Injectable } from '@angular/core';
import fetch from 'node-fetch';
import { FileAccessBase } from './io/file-access.base';
import { nativeImage, NativeImage, Size } from 'electron';
import { createJimp } from '@jimp/core';
import { defaultFormats, defaultPlugins } from 'jimp';

function webp() {
    let decoderPromise: Promise<typeof import('@jsquash/webp/decode.js')> | undefined;

    return {
        mime: 'image/webp' as const,
        hasAlpha: true,
        encode: () => {
            throw new Error('WebP encoding is not supported');
        },
        decode: async (data: Buffer) => {
            decoderPromise ??= Promise.all([
                import('@jsquash/webp/decode.js'),
                import('@jsquash/webp/codec/dec/webp_dec.wasm'),
            ]).then(async ([decoder, wasm]) => {
                await decoder.init({ wasmBinary: Buffer.from(wasm.default.split(',')[1], 'base64') });
                return decoder;
            });

            const decoder = await decoderPromise;
            const bitmap = await decoder.default(new Uint8Array(data).buffer);

            return { width: bitmap.width, height: bitmap.height, data: Buffer.from(new Uint8Array(bitmap.data)) };
        },
    };
}

const Jimp = createJimp({ formats: [...defaultFormats, webp], plugins: defaultPlugins });

let jpegDecoderPromise: Promise<typeof import('@jsquash/jpeg/decode.js')> | undefined;

// mozjpeg recovers damaged (e.g. truncated) JPEG data which Jimp's decoder rejects.
async function decodeDamagedJpegAsync(data: Buffer) {
    jpegDecoderPromise ??= Promise.all([
        import('@jsquash/jpeg/decode.js'),
        import('@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm'),
    ]).then(async ([decoder, wasm]) => {
        await decoder.init({ wasmBinary: Buffer.from(wasm.default.split(',')[1], 'base64') });
        return decoder;
    });

    const decoder = await jpegDecoderPromise;
    const bitmap = await decoder.default(new Uint8Array(data).buffer);

    return { width: bitmap.width, height: bitmap.height, data: Buffer.from(new Uint8Array(bitmap.data)) };
}

@Injectable()
export class ImageProcessor {
    public constructor(private fileAccess: FileAccessBase) {}

    public async convertImageBufferToFileAsync(imageBuffer: Buffer, imagePath: string): Promise<void> {
        await this.fileAccess.writeBufferToFileAsync(imagePath, imageBuffer);
    }

    public async convertLocalImageToBufferAsync(imagePath: string): Promise<Buffer> {
        return await this.fileAccess.getFileContentAsBufferAsync(imagePath);
    }

    public async convertOnlineImageToBufferAsync(imageUrl: string): Promise<Buffer> {
        // eslint-disable-next-line @typescript-eslint/no-unsafe-call
        const response: Response = (await fetch(imageUrl)) as Response;
        const imageArrayBuffer: ArrayBuffer = await response.arrayBuffer();
        return Buffer.from(imageArrayBuffer);
    }

    public convertBufferToImageUrl(imageBuffer: Buffer): string {
        return 'data:image/jpg;base64,' + imageBuffer.toString('base64');
    }

    public async toResizedJpegBufferAsync(imageBuffer: Buffer, maxWidth: number, maxHeight: number, jpegQuality: number): Promise<Buffer> {
        let image: NativeImage = nativeImage.createFromBuffer(imageBuffer);

        // NativeImage is very fast, but only supports PNG and JPG. For other formats, it returns an empty image.
        if (!image.isEmpty()) {
            const imageSize: Size = image.getSize();

            if (imageSize.width > maxWidth || imageSize.height > maxHeight) {
                image = image.resize({ ...this.fitSize(imageSize, maxWidth, maxHeight), quality: 'best' });
            }

            return image.toJPEG(jpegQuality);
        }

        // Fallback using Jimp, which is much slower than NativeImage.
        const fallbackImage = await this.readWithFallbackAsync(imageBuffer);
        if (fallbackImage.bitmap.width > maxWidth || fallbackImage.bitmap.height > maxHeight) {
            const size: Size = this.fitSize(fallbackImage.bitmap, maxWidth, maxHeight);
            fallbackImage.resize({ w: size.width, h: size.height });
        }

        return await fallbackImage.getBuffer('image/jpeg', { quality: jpegQuality });
    }

    public async toJpegBufferAsync(imageBuffer: Buffer, jpegQuality: number): Promise<Buffer> {
        const image: NativeImage = nativeImage.createFromBuffer(imageBuffer);

        // NativeImage is very fast, but only supports PNG and JPG. For other formats, it returns an empty image.
        if (!image.isEmpty()) {
            return image.toJPEG(jpegQuality);
        }

        const fallbackImage = await this.readWithFallbackAsync(imageBuffer);

        return await fallbackImage.getBuffer('image/jpeg', { quality: jpegQuality });
    }

    private async readWithFallbackAsync(imageBuffer: Buffer) {
        try {
            return await Jimp.read(imageBuffer);
        } catch (e: unknown) {
            const isJpeg: boolean = imageBuffer[0] === 0xff && imageBuffer[1] === 0xd8;

            if (!isJpeg) {
                throw e;
            }

            return Jimp.fromBitmap(await decodeDamagedJpegAsync(imageBuffer));
        }
    }

    private fitSize(size: Size, maxWidth: number, maxHeight: number): Size {
        const scale: number = Math.min(maxWidth / size.width, maxHeight / size.height);

        return { width: Math.max(1, Math.round(size.width * scale)), height: Math.max(1, Math.round(size.height * scale)) };
    }
}
