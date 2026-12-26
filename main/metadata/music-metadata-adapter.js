// Keep ESM loading in the external Node loader, including in Angular's bundle.
const { loadEsm } = require('load-esm');
const { promises: fs } = require('fs');
exports.updateFile = async (path, patch, rating) => {
    const { MediaFile, updateFile } = await loadEsm('music-metadata');
    const id3 = /\.(mp3|wav|aac)$/i.test(path);
    const metadata = await parseFirstOfSeveralId3Tags(path);
    const file = metadata ? new MediaFile(path, metadata) : id3 ? await MediaFile.open(path) : undefined;
    const replaceId3 = metadata || file?.metadata.format.tagTypes.some((type) => ['ID3v2.2', 'ID3v2.3'].includes(type));
    if (patch.picture) {
        const { fileTypeFromBuffer } = await loadEsm('file-type');
        const pictures = await Promise.all(
            patch.picture.map(async (picture) => {
                const type = await fileTypeFromBuffer(picture.data);
                if (!type || !type.mime.startsWith('image/')) {
                    throw new Error('Unsupported artwork image');
                }
                return { ...picture, format: type.mime };
            }),
        );
        patch = { ...patch, picture: pictures };
    }
    if (rating !== undefined) {
        if (file) {
            const ratings = file.metadata.common.rating ?? [];
            const preferred = ratings.find((entry) => entry.source === owner) || ratings[0];
            const score = RatingConverter.starToPopMRating(rating);
            const value = score === 0 ? undefined : (score - 1) / 254;
            if (preferred) {
                preferred.rating = value;
            } else {
                ratings.push({ source: owner, rating: value });
            }
            patch = { ...patch, rating: ratings };
        } else if (/\.(mp4|m4a|m4r)$/i.test(path)) {
            patch = { ...patch, native: { ...patch.native, '----:com.apple.iTunes:DOPAMINE_RATING': String(rating) } };
        } else {
            patch = { ...patch, native: { ...patch.native, 'RATING:dopamine': String(rating / 10) } };
        }
    }
    // Replacement needs the full parsed common tags. Ordinary edits can patch just the changed fields.
    if (replaceId3) {
        Object.assign(file.metadata.common, patch);
        return file.save({ replaceId3: true });
    }
    return updateFile(path, patch);
};

const { RatingConverter } = require('../background-work/indexing/rating-converter');
const owner = 'Windows Media Player 9 Series';
// Files can start with several ID3v2 tags. music-metadata combines these and prefers the one with the highest ID3 version, but the
// first one is the newest, because programs add tags at the start. So, only use the first one which has a title.
async function parseFirstOfSeveralId3Tags(path, options) {
    if (!/\.(mp3|aac)$/i.test(path)) {
        return undefined;
    }
    const offsets = [0];
    const file = await fs.open(path);
    try {
        const header = Buffer.alloc(10);
        while ((await file.read(header, 0, 10, offsets.at(-1))).bytesRead === 10 && header.toString('latin1', 0, 3) === 'ID3') {
            const size = header.subarray(6).reduce((total, byte) => total * 128 + byte, 0);
            const footerSize = (header[5] & 0x10) === 0 ? 0 : 10;
            offsets.push(offsets.at(-1) + 10 + size + footerSize);
        }
    } finally {
        await file.close();
    }
    if (offsets.length < 3) {
        return undefined;
    }
    const { parseBuffer } = await loadEsm('music-metadata');
    const data = await fs.readFile(path);
    const audio = data.subarray(offsets.pop());
    for (const [index, offset] of offsets.entries()) {
        const tag = data.subarray(offset, offsets[index + 1] ?? data.length - audio.length);
        const metadata = await parseBuffer(Buffer.concat([tag, audio]), { path }, options);
        if (Object.values(metadata.native).some((tags) => tags.some(({ id }) => id === 'TIT2' || id === 'TT2'))) {
            return metadata;
        }
    }
    return undefined;
}
async function parse(path, options) {
    const { parseFile } = await loadEsm('music-metadata');
    const { duration = true, ...other } = options ?? {};
    // Headers provide the duration of most files. Without one, a constant bitrate MPEG stream takes it from the file size;
    // only other streams, such as VBR MPEG without a VBR header, count their frames.
    const parseOptions = duration ? { ...other, duration: true, estimateCbrDuration: true } : { ...other, duration: false };
    return (await parseFirstOfSeveralId3Tags(path, parseOptions)) ?? parseFile(path, parseOptions);
}
const number = (value) => (Number.isFinite(value) ? value : 0);

const formatLrcTimestamp = (ms) => {
    const totalMs = Math.round(Math.max(0, ms));
    const minutes = Math.floor(totalMs / 60000);
    const seconds = ((totalMs % 60000) / 1000).toFixed(3).padStart(6, '0');
    return `[${String(minutes).padStart(2, '0')}:${seconds}]`;
};
const isTimedLyricsEntry = (value) =>
    (value.timeStampFormat ?? 2) === 2 &&
    Boolean(value.syncText?.length) &&
    value.syncText.some((line) => typeof line.timestamp === 'number');
const formatLyrics = (entries) => {
    if (!entries?.length) {
        return '';
    }
    const timedEntry = entries.find(isTimedLyricsEntry);
    if (timedEntry) {
        return timedEntry.syncText
            .filter((line) => typeof line.timestamp === 'number')
            .map((line) => `${formatLrcTimestamp(line.timestamp)}${(line.text ?? '').replace(/\r?\n/g, ' ')}`)
            .join('\n');
    }
    for (const value of entries) {
        const text = value.text || value.syncText?.map((line) => line.text ?? '').join('\n') || '';
        if (text.length > 0) {
            return text;
        }
    }
    return '';
}

// Tags which are used in CAF files, but which music-metadata doesn't map because they aren't in Apple's specification
const readExtraCafTags = (tags) => {
    const get = (key) => tags.find((tag) => tag.id.toLowerCase() === key)?.value;
    const [discNumber, discTotal] = (get('disc number') || '').split('/').map(Number);
    const comment = get('comment');
    const lyrics = get('lyrics');
    return {
        albumArtist: get('album artist'),
        discNumber,
        discTotal,
        comments: comment ? [{ text: comment }] : undefined,
        lyrics: lyrics ? [{ text: lyrics }] : undefined,
    };
};

// music-metadata splits values at null characters for ID3 tags, but not for Vorbis comments (e.g. FLAC).
const splitAtNull = (values) => values.flatMap((value) => value.split('\0')).filter((value) => value !== '');
exports.readMetadata = async (path, options) => {
    const { common, format: f, native } = await parse(path, options);
    const c = native.CAF ? { ...readExtraCafTags(native.CAF), ...common } : common;
    const frames = Object.entries(native)
        .filter(([key]) => key.startsWith('ID3v2'))
        .flatMap(([, tags]) => tags.filter((tag) => tag.id === 'POPM').map((tag) => tag.value));
    const frame = frames.find((frame) => frame.email === owner) || frames[0];
    const customRating = (native.iTunes || []).find((tag) => tag.id === '----:com.apple.iTunes:DOPAMINE_RATING');
    const commonRating = c.rating?.find((value) => value.source === 'dopamine') || c.rating?.[0];
    const rating = frame
        ? RatingConverter.popMToStarRating(frame.rating)
        : customRating
          ? Number(customRating.value)
          : Math.round(number(commonRating?.rating) * 10);
    const picture = c.picture?.find((picture) => picture.type === 'Cover (front)') || c.picture?.[0];
    return {
        path,
        title: c.title || '',
        album: c.album || '',
        artists: splitAtNull(c.artists?.length ? c.artists : c.artist ? [c.artist] : []),
        albumArtists: splitAtNull(c.albumArtists?.length ? c.albumArtists : c.albumArtist ? [c.albumArtist] : []),
        genres: splitAtNull(c.genres || []),
        comment: c.comments?.map((value) => value.text).join('\n') || '',
        grouping: c.grouping || '',
        year: number(c.year),
        trackNumber: number(c.trackNumber),
        trackCount: number(c.trackTotal),
        discNumber: number(c.discNumber),
        discCount: number(c.discTotal),
        lyrics: formatLyrics(c.lyrics),
        picture: picture ? Buffer.from(picture.data) : undefined,
        composers: c.composers || [],
        conductor: c.conductors?.join('; ') || '',
        beatsPerMinute: number(c.bpm),
        rating: Math.max(0, Math.min(10, number(rating))),
        bitRate: Math.round(number(f.bitrate) / 1000),
        sampleRate: number(f.sampleRate),
        durationInMilliseconds: number(f.duration) * 1000,
        replayGainTrackGain: number(c.replayGainTrackGain?.dB),
        replayGainTrackPeak: number(c.replayGainTrackPeak?.ratio),
        replayGainAlbumGain: number(c.replayGainAlbumGain?.dB),
        replayGainAlbumPeak: number(c.replayGainAlbumPeak?.ratio),
    };
};
