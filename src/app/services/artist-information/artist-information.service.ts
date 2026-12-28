import { Injectable } from '@angular/core';
import { DownloadServiceBase } from '../download/download.service.base';
import { OnlineArtist } from '../download/online-artist';
import { Logger } from '../../common/logger';
import { StringUtils } from '../../common/utils/string-utils';
import { TrackModel } from '../track/track-model';
import { ArtistInformation } from './artist-information';
import { ArtistInformationFactory } from './artist-information-factory';
import { TranslatorServiceBase } from '../translator/translator.service.base';
import { ArtistInformationServiceBase } from './artist-information.service.base';
import { OnlineArtistImageGetter } from './online-artist-image-getter';

@Injectable()
export class ArtistInformationService implements ArtistInformationServiceBase {
    public constructor(
        private translatorService: TranslatorServiceBase,
        private artistInformationFactory: ArtistInformationFactory,
        private onlineArtistImageGetter: OnlineArtistImageGetter,
        private downloadService: DownloadServiceBase,
        private logger: Logger,
    ) {}

    private cachedArtistInformation: ArtistInformation = ArtistInformation.empty();

    public getQuickArtistInformation(track: TrackModel | undefined): ArtistInformation {
        if (track == undefined) {
            return ArtistInformation.empty();
        }

        return this.artistInformationFactory.create(track.rawFirstArtist, '', '', '');
    }

    public async getArtistInformationAsync(track: TrackModel | undefined): Promise<ArtistInformation> {
        let artistInformation: ArtistInformation = ArtistInformation.empty();

        if (track == undefined) {
            return artistInformation;
        }

        if (StringUtils.isNullOrWhiteSpace(track.rawFirstArtist)) {
            return artistInformation;
        }

        if (this.cachedArtistInformation != ArtistInformation.empty() && this.cachedArtistInformation.name === track.rawFirstArtist) {
            return this.cachedArtistInformation;
        }

        let onlineArtist: OnlineArtist | undefined;

        try {
            onlineArtist = await this.downloadService.getArtistAsync(track.rawFirstArtist, this.translatorService.get('language-code'));
        } catch (e: unknown) {
            this.logger.error(e, 'Could not get artist information', 'ArtistInformationService', 'getArtistInformationAsync');
        }

        if (onlineArtist == undefined) {
            return this.getQuickArtistInformation(track);
        }

        let artistImageUrl: string = '';

        try {
            if (!StringUtils.isNullOrWhiteSpace(onlineArtist.musicBrainzId)) {
                artistImageUrl = (await this.onlineArtistImageGetter.getResizedArtistImageAsync(onlineArtist.musicBrainzId, 300)) ?? '';
            }
        } catch (e: unknown) {
            this.logger.error(e, 'Could not get artistImageUrl', 'ArtistInformationService', 'getArtistInformationAsync');
        }

        let biography: string = '';

        if (!StringUtils.isNullOrWhiteSpace(onlineArtist.biography)) {
            biography = this.removeUrlAndConvertLineBreaks(onlineArtist.biography);
        }

        artistInformation = this.artistInformationFactory.create(onlineArtist.name, onlineArtist.url, artistImageUrl, biography);

        // Similar artists
        if (onlineArtist.similarArtists.length > 0) {
            for (const similarArtist of onlineArtist.similarArtists) {
                try {
                    const artist: OnlineArtist | undefined = await this.downloadService.getArtistAsync(similarArtist.name, 'EN');

                    if (artist == undefined) {
                        continue;
                    }

                    // Last.fm was so nice to break their artist image API. So we need to get images from elsewhere.
                    let similarArtistImageUrl: string = '';
                    try {
                        if (!StringUtils.isNullOrWhiteSpace(artist.musicBrainzId)) {
                            similarArtistImageUrl = (await this.onlineArtistImageGetter.getArtistImageAsync(artist.musicBrainzId)) ?? '';
                        }
                    } catch (e: unknown) {
                        this.logger.warn(
                            `Could not get image for similar artist '${similarArtist.name}': ${String(e)}`,
                            'ArtistInformationService',
                            'getArtistInformationAsync',
                        );
                    }
                    artistInformation.addSimilarArtist(artist.name, artist.url, similarArtistImageUrl);
                } catch (e: unknown) {
                    this.logger.error(
                        e,
                        `Could not get info for similar artist '${similarArtist.name}'`,
                        'ArtistInformationService',
                        'getArtistInformationAsync',
                    );
                }
            }
        }

        this.cachedArtistInformation = artistInformation;

        return artistInformation;
    }

    private removeUrlAndConvertLineBreaks(biography: string): string {
        // Removes the URL from the Biography content and converts line breaks to html breaks
        return biography
            .replace(/(<a.*$)/, '')
            .replace(/\n/g, '<br/>')
            .trim();
    }
}
