// Keep ESM loading in the external Node loader, including in Angular's bundle.
const { loadEsm } = require('load-esm');
exports.updateFile = async (path, patch, rating) => {
    const { MediaFile, updateFile } = await loadEsm('music-metadata');
    const id3 = /\.(mp3|wav)$/i.test(path);
    const file = id3 ? await MediaFile.open(path) : undefined;
    const legacy = file?.metadata.format.tagTypes.some((type) => ['ID3v2.2', 'ID3v2.3'].includes(type));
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
        } else if (/\.(mp4|m4a)$/i.test(path)) {
            patch = { ...patch, native: { ...patch.native, '----:com.apple.iTunes:DOPAMINE_RATING': String(rating) } };
        } else {
            patch = { ...patch, native: { ...patch.native, 'RATING:dopamine': String(rating / 10) } };
        }
    }
    // Replacement needs the full parsed common tags. Ordinary edits can patch just the changed fields.
    if (legacy) {
        Object.assign(file.metadata.common, patch);
        return file.save({ replaceId3: true });
    }
    return updateFile(path, patch);
};

const { RatingConverter } = require('../background-work/indexing/rating-converter');
const owner = 'Windows Media Player 9 Series';
async function parse(path, options) {
    const { parseFile } = await loadEsm('music-metadata');
    const { duration = true, ...other } = options ?? {};
    // Headers provide the duration of most files. Without one, a constant bitrate MPEG stream takes it from the file size;
    // only other streams, such as VBR MPEG without a VBR header, count their frames.
    return parseFile(path, duration ? { ...other, duration: true, estimateCbrDuration: true } : { ...other, duration: false });
}
const number = (value) => (Number.isFinite(value) ? value : 0);
const isTimed = (value) => value.timeStampFormat === 2 && value.syncText?.length > 0;
const timeTag = (milliseconds) => {
    const minutes = String(Math.floor(milliseconds / 60000)).padStart(2, '0');
    const seconds = ((milliseconds % 60000) / 1000).toFixed(3).padStart(6, '0');
    return `[${minutes}:${seconds}]`;
};
// music-metadata splits embedded LRC into plain text and timestamps. Rebuild the LRC, so that the lyrics can be synced.
function lyricsToText(value) {
    const lines = value.syncText ?? [];
    // Untimed lines are in text but not in syncText: keep the plain text, so that they don't get lost.
    if (isTimed(value) && (!value.text || value.text.split('\n').length === lines.length)) {
        return lines.map((line) => timeTag(line.timestamp) + line.text.replace(/^\n/, '')).join('\n');
    }
    return value.text || lines.map((line) => line.text).join('\n');
}
function readLyrics(lyrics = []) {
    // Prefer a synced entry, so that plain and timed copies are not concatenated.
    const synced = lyrics.find(isTimed);
    return (synced ? [synced] : lyrics).map(lyricsToText).join('\n');
}
exports.readMetadata = async (path, options) => {
    const { common: c, format: f, native } = await parse(path, options);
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
        artists: c.artists?.length ? c.artists : c.artist ? [c.artist] : [],
        albumArtists: c.albumArtists?.length ? c.albumArtists : c.albumArtist ? [c.albumArtist] : [],
        genres: c.genres || [],
        comment: c.comments?.map((value) => value.text).join('\n') || '',
        grouping: c.grouping || '',
        year: number(c.year),
        trackNumber: number(c.trackNumber),
        trackCount: number(c.trackTotal),
        discNumber: number(c.discNumber),
        discCount: number(c.discTotal),
        lyrics: readLyrics(c.lyrics),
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
