const { File, PictureType, TagTypes, Id3v2FrameClassType } = require('@digimezzo/node-taglib-sharp');
const { RatingConverter } = require('./rating-converter');

class TagLibFileMetadata {
    #windowsPopMUser = 'Windows Media Player 9 Series';

    constructor(path, includePicture = true) {
        this.path = path;
        this.includePicture = includePicture;
        this.bitRate = 0;
        this.sampleRate = 0;
        this.durationInMilliseconds = 0;
        this.title = '';
        this.album = '';
        this.albumArtists = [];
        this.artists = [];
        this.genres = [];
        this.comment = '';
        this.grouping = '';
        this.year = 0;
        this.trackNumber = 0;
        this.trackCount = 0;
        this.discNumber = 0;
        this.discCount = 0;
        this.lyrics = '';
        this.picture = undefined;
        this.rating = 0;
        this.composers = [];
        this.conductor = '';
        this.beatsPerMinute = 0;
        this.replayGainTrackGain = 0;
        this.replayGainTrackPeak = 0;
        this.replayGainAlbumGain = 0;
        this.replayGainAlbumPeak = 0;

        this.#load();
    }

    #load() {
        const tagLibFile = File.createFromPath(this.path);

        const tag = tagLibFile.tag;
        if (tag !== undefined) {
            this.artists = tag.performers ?? [];
            this.title = tag.title ?? '';
            this.album = tag.album ?? '';

            const albumArtists = tag.albumArtists;
            if (albumArtists !== undefined) {
                if (this.path.toLowerCase().endsWith('.wav')) {
                    // .wav files have limited tagging capabilities. RIFF INFO tags are used to store metadata in .wav files.
                    // There seems to be no dedicated tag for album artists in the RIFF INFO tags. Artist is stored in the 'IART' tag.
                    // node-taglib-sharp reads the album artist from the RIFF 'IART' tag, but adds a null character at the end of the string.
                    // That is why we remove all null characters from all strings in the array here.
                    this.albumArtists = (albumArtists ?? []).map((a) => a.replace(/\u0000/g, ''));
                } else {
                    this.albumArtists = albumArtists ?? [];
                }
            }

            this.genres = tag.genres ?? [];

            const year = tag.year;
            if (year !== undefined && !Number.isNaN(year)) {
                this.year = year ?? 0;
            }

            this.comment = tag.comment ?? '';
            this.grouping = tag.grouping ?? '';

            const track = tag.track;
            if (track !== undefined && !Number.isNaN(track)) {
                this.trackNumber = track ?? 0;
            }

            const trackCount = tag.trackCount;
            if (trackCount !== undefined && !Number.isNaN(trackCount)) {
                this.trackCount = trackCount ?? 0;
            }

            const disc = tag.disc;
            if (disc !== undefined && !Number.isNaN(disc)) {
                this.discNumber = disc ?? 0;
            }

            const discCount = tag.discCount;
            if (discCount !== undefined && !Number.isNaN(discCount)) {
                this.discCount = discCount ?? 0;
            }

            this.lyrics = tag.lyrics ?? '';
            this.composers = tag.composers ?? [];
            this.conductor = tag.conductor ?? '';

            const beatsPerMinute = tag.beatsPerMinute;
            if (beatsPerMinute !== undefined && !Number.isNaN(beatsPerMinute)) {
                this.beatsPerMinute = beatsPerMinute ?? 0;
            }

            const replayGainTrackGain = tag.replayGainTrackGain;
            if (replayGainTrackGain !== undefined && !Number.isNaN(replayGainTrackGain)) {
                this.replayGainTrackGain = replayGainTrackGain ?? 0;
            }

            const replayGainTrackPeak = tag.replayGainTrackPeak;
            if (replayGainTrackPeak !== undefined && !Number.isNaN(replayGainTrackPeak)) {
                this.replayGainTrackPeak = replayGainTrackPeak ?? 0;
            }

            const replayGainAlbumGain = tag.replayGainAlbumGain;
            if (replayGainAlbumGain !== undefined && !Number.isNaN(replayGainAlbumGain)) {
                this.replayGainAlbumGain = replayGainAlbumGain ?? 0;
            }

            const replayGainAlbumPeak = tag.replayGainAlbumPeak;
            if (replayGainAlbumPeak !== undefined && !Number.isNaN(replayGainAlbumPeak)) {
                this.replayGainAlbumPeak = replayGainAlbumPeak ?? 0;
            }

            const pictures = this.includePicture ? tag.pictures : undefined;
            if (pictures !== undefined && pictures.length > 0) {
                let couldGetPicture = false;

                for (const picture of pictures.filter((x) => x.type !== PictureType.NotAPicture)) {
                    if (!couldGetPicture) {
                        try {
                            this.picture = Buffer.from(picture.data.toBase64String(), 'base64');
                            couldGetPicture = true;
                        } catch (error) {
                            // Intended suppression
                        }
                    }
                }
            }
        }

        const properties = tagLibFile.properties;
        if (properties !== undefined) {
            const duration = properties.durationMilliseconds;
            if (duration !== undefined && !Number.isNaN(duration)) {
                this.durationInMilliseconds = duration ?? 0;
            }

            const bitRate = properties.audioBitrate;
            if (bitRate !== undefined && !Number.isNaN(bitRate)) {
                this.bitRate = bitRate ?? 0;
            }

            const sampleRate = properties.audioSampleRate;
            if (sampleRate !== undefined && !Number.isNaN(sampleRate)) {
                this.sampleRate = sampleRate ?? 0;
            }
        }

        try {
            this.rating = this.#readRatingFromFile(tagLibFile) ?? 0;
        } catch (error) {
            // Intended suppression
        }
    }

    #readRatingFromFile(tagLibFile) {
        const id3v2Tag = tagLibFile.getTag(TagTypes.Id3v2, true);
        const allPopularimeterFrames = id3v2Tag.getFramesByClassType(Id3v2FrameClassType.PopularimeterFrame);

        if (allPopularimeterFrames.length === 0) {
            return 0;
        }

        const popularimeterFramesForWindowsUser = allPopularimeterFrames.filter((x) => x.user === this.#windowsPopMUser);

        if (popularimeterFramesForWindowsUser.length > 0) {
            return RatingConverter.popMToStarRating(popularimeterFramesForWindowsUser[0].rating);
        }

        return RatingConverter.popMToStarRating(allPopularimeterFrames[0].rating);
    }
}

exports.TagLibFileMetadata = TagLibFileMetadata;
