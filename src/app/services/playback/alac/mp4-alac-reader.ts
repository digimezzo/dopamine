export interface Mp4AlacTrack {
    // ALACSpecificConfig, 24 bytes
    cookie: Uint8Array;
    frames: Uint8Array[];
}

interface Box {
    type: string;
    start: number;
    end: number;
}

// Returns the ALAC track of an MP4 file, or undefined if there is none (e.g. AAC files).
export function readMp4AlacTrack(data: Uint8Array): Mp4AlacTrack | undefined {
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const u32 = (offset: number): number => view.getUint32(offset);
    const text = (offset: number): string => String.fromCharCode(...data.subarray(offset, offset + 4));

    const boxes = (start: number, end: number): Box[] => {
        const result: Box[] = [];
        let offset = start;

        while (offset + 8 <= end) {
            let size = u32(offset);
            let header = 8;

            if (size === 1 && offset + 16 <= end) {
                size = u32(offset + 8) * 2 ** 32 + u32(offset + 12);
                header = 16;
            } else if (size === 0) {
                size = end - offset;
            }

            if (size < header || offset + size > end) {
                break;
            }

            result.push({ type: text(offset + 4), start: offset + header, end: offset + size });
            offset += size;
        }

        return result;
    };

    const child = (parent: Box | undefined, type: string): Box | undefined =>
        parent ? boxes(parent.start, parent.end).find((box) => box.type === type) : undefined;

    const movie = boxes(0, data.length).find((box) => box.type === 'moov');

    if (!movie) {
        return undefined;
    }

    for (const track of boxes(movie.start, movie.end).filter((box) => box.type === 'trak')) {
        const table = child(child(child(track, 'mdia'), 'minf'), 'stbl');
        const description = child(table, 'stsd');

        if (!table || !description) {
            continue;
        }

        // stsd: version/flags and entry count precede the entries
        const entry = boxes(description.start + 8, description.end).find((box) => box.type === 'alac');

        if (!entry) {
            continue;
        }

        // The sample entry has 28 bytes of fields (more for QuickTime versions 1 and 2) before its child boxes.
        const version = view.getUint16(entry.start + 8);
        const childrenStart = entry.start + 28 + (version === 1 ? 16 : version === 2 ? 36 : 0);
        const children = boxes(childrenStart, entry.end);
        const config =
            children.find((box) => box.type === 'alac') ??
            child(
                children.find((box) => box.type === 'wave'),
                'alac',
            );

        const sizes = child(table, 'stsz');
        const sampleToChunk = child(table, 'stsc');
        const offsets32 = child(table, 'stco');
        const offsets = offsets32 ?? child(table, 'co64');

        if (!config || config.end - config.start < 28 || !sizes || !sampleToChunk || !offsets) {
            throw new Error('Incomplete ALAC track');
        }

        const fixedSize = u32(sizes.start + 4);
        const sampleCount = u32(sizes.start + 8);
        const chunkCount = u32(offsets.start + 4);
        const runCount = u32(sampleToChunk.start + 4);
        const frames: Uint8Array[] = [];
        let run = 0;

        for (let chunk = 0; chunk < chunkCount && frames.length < sampleCount; chunk++) {
            // stsc runs are (first chunk (1-based), samples per chunk, description index)
            while (run + 1 < runCount && u32(sampleToChunk.start + 8 + (run + 1) * 12) <= chunk + 1) {
                run++;
            }

            const samplesInChunk = u32(sampleToChunk.start + 8 + run * 12 + 4);
            let offset = offsets32
                ? u32(offsets.start + 8 + chunk * 4)
                : u32(offsets.start + 8 + chunk * 8) * 2 ** 32 + u32(offsets.start + 12 + chunk * 8);

            for (let i = 0; i < samplesInChunk && frames.length < sampleCount; i++) {
                const size = fixedSize !== 0 ? fixedSize : u32(sizes.start + 12 + frames.length * 4);

                if (offset + size > data.length) {
                    throw new Error('Truncated ALAC file');
                }

                frames.push(data.subarray(offset, offset + size));
                offset += size;
            }
        }

        if (frames.length === 0) {
            // e.g. fragmented MP4, which is not supported
            throw new Error('No ALAC frames found');
        }

        return { cookie: data.slice(config.end - 24, config.end), frames: frames };
    }

    return undefined;
}
