// Keep ESM loading in the external Node loader, including in Angular's bundle.
const { loadEsm } = require('load-esm');
const { promises: fs } = require('fs');
exports.updateFile = async (path, patch, rating) => {
    const { MediaFile, updateFile } = await loadEsm('music-metadata');
    const id3 = /\.(mp3|wav|aac)$/i.test(path);
    // ID3v2.3 separates names with slashes, which are also part of names like AC/DC. So, keep each text whole and split it below.
    const options = { id3v23Separator: '' };
    const metadata = await parseFirstOfSeveralId3Tags(path, options);
    const file = metadata ? new MediaFile(path, metadata) : id3 ? await MediaFile.open(path, options) : undefined;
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
    if (patch.comments !== undefined) {
        // The editor doesn't show the data of iTunes, so keep it when the comment changes
        const iTunesData = (file?.metadata.common.comments ?? []).filter(isITunesData);
        if (iTunesData.length > 0) {
            patch = { ...patch, comments: [...(patch.comments ? [{ text: patch.comments }] : []), ...iTunesData] };
        }
    }
    // Replacement needs the full parsed common tags. Ordinary edits can patch just the changed fields.
    if (replaceId3) {
        const { common } = file.metadata;
        splitId3v23Values(common);
        Object.assign(common, patch);
        return file.save({ replaceId3: true });
    }
    return updateFile(path, patch);
};

const { RatingConverter } = require('../background-work/indexing/rating-converter');
const { splitNames } = require('./unsplittable-names');
const owner = 'Windows Media Player 9 Series';

// Fields which can contain several values. Single value fields, such as the original artist, are written back as they are.
const ID3_NAME_FIELDS = ['composers', 'lyricists'];
const ID3_OTHER_LIST_FIELDS = ['isrcs', 'mbArtistId', 'mbComposerId', 'mbOriginalArtistId', 'mbAlbumArtistId', 'releaseType'];

function splitId3v23Values(common) {
    // Without a separate list of artists (TXXX:ARTISTS), the artists come from the artist text
    const artists = common.artists ?? (common.artist ? [common.artist] : []);
    if (artists.length > 0) {
        const isArtistText = artists[0] === common.artist;
        common.artists = artists.flatMap(splitNames);
        if (isArtistText) {
            common.artist = common.artists[0];
        }
    }
    for (const field of ID3_NAME_FIELDS) {
        if (common[field]) {
            common[field] = common[field].flatMap(splitNames);
        }
    }
    for (const field of ID3_OTHER_LIST_FIELDS) {
        if (common[field]) {
            common[field] = common[field].flatMap((value) => value.split('/'));
        }
    }
}

// An ID3v2 tag starts with 'ID3', 2 bytes for the version, 1 byte for the flags and 4 bytes for the size.
// See https://id3.org/id3v2.4.0-structure
const ID3_IDENTIFIER = 'ID3';
const ID3_FLAGS_OFFSET = 5;
const ID3_SIZE_OFFSET = 6;
const ID3_HEADER_SIZE = 10;
const ID3_FOOTER_SIZE = 10;
const ID3_FOOTER_FLAG = 0b00010000;
const ID3_TITLE_FRAMES = ['TIT2', 'TT2']; // TT2 is used by ID3v2.2

async function findId3TagsAtStart(path) {
    const tags = [];
    const file = await fs.open(path);
    try {
        const header = Buffer.alloc(ID3_HEADER_SIZE);
        let start = 0;
        while (
            (await file.read(header, 0, ID3_HEADER_SIZE, start)).bytesRead === ID3_HEADER_SIZE &&
            header.toString('latin1', 0, ID3_IDENTIFIER.length) === ID3_IDENTIFIER
        ) {
            // Only the lower 7 bits of each byte are used for the size
            const size = header.subarray(ID3_SIZE_OFFSET).reduce((total, byte) => (total << 7) | byte, 0);
            const hasFooter = (header[ID3_FLAGS_OFFSET] & ID3_FOOTER_FLAG) !== 0;
            const end = start + ID3_HEADER_SIZE + size + (hasFooter ? ID3_FOOTER_SIZE : 0);
            tags.push({ start, end });
            start = end;
        }
    } finally {
        await file.close();
    }
    return tags;
}

// Files can start with several ID3v2 tags. music-metadata combines these and prefers the one with the highest ID3 version, but the
// first one is the newest, because programs add tags at the start. So, only use the first one which has a title.
async function parseFirstOfSeveralId3Tags(path, options) {
    const tags = /\.(mp3|aac)$/i.test(path) ? await findId3TagsAtStart(path) : [];
    if (tags.length <= 1) {
        return undefined;
    }
    const { parseBuffer } = await loadEsm('music-metadata');
    const data = await fs.readFile(path);
    const audio = data.subarray(tags.at(-1).end);
    for (const { start, end } of tags) {
        const metadata = await parseBuffer(Buffer.concat([data.subarray(start, end), audio]), { path }, options);
        const frames = Object.values(metadata.native).flat();
        if (frames.some((frame) => ID3_TITLE_FRAMES.includes(frame.id))) {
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

// iTunes stores its own data in ID3 comments, such as iTunNORM (volume) and iTunSMPB (gapless playback)
const isITunesData = (comment) => Boolean(comment.descriptor?.startsWith('iTun'));

// Many files contain the same comment several times, e.g. once per language
const readComment = (comments) => {
    const texts = (comments || []).filter((comment) => !isITunesData(comment)).map((comment) => (comment.text || '').trim());
    return [...new Set(texts)].filter((text) => text !== '').join('\n');
};

// music-metadata splits values at null characters for ID3 tags, but not for Vorbis comments (e.g. FLAC).
const splitAtNull = (values) => values.flatMap((value) => value.split('\0')).filter((value) => value !== '');
// music-metadata doesn't support MIDI files
const readMidi = async (path) => {
    const { BasicMIDI } = await loadEsm('spessasynth_core');
    const midi = BasicMIDI.fromArrayBuffer(new Uint8Array(await fs.readFile(path)).buffer);
    return {
        common: { title: midi.getName()?.trim() },
        // Includes the 2 seconds which the player adds to let the last notes ring out
        format: { duration: midi.duration + 2 },
        native: {},
    };
};

exports.readMetadata = async (path, options) => {
    const { common, format: f, native } = /\.midi?$/i.test(path) ? await readMidi(path) : await parse(path, options);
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
        comment: readComment(c.comments),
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

/** Technical properties of the audio in a file. Properties which the file does not provide are 0, empty or undefined. */
exports.readAudioProperties = async (path) => {
    const { format: f } = /\.midi?$/i.test(path) ? await readMidi(path) : await parse(path, { skipCovers: true });
    return {
        codec: f.codec || '',
        bitRate: Math.round(number(f.bitrate) / 1000),
        sampleRate: number(f.sampleRate),
        bitsPerSample: number(f.bitsPerSample),
        numberOfChannels: number(f.numberOfChannels),
        durationInMilliseconds: number(f.duration) * 1000,
        lossless: f.lossless,
    };
};
