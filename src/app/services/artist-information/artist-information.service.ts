import { Injectable } from '@angular/core';
import { DownloadServiceBase } from '../download/download.service.base';
import { OnlineArtist, OnlineSimilarArtist } from '../download/online-artist';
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

    public getQuickArtistInformation(track: Pick<TrackModel, 'rawFirstArtist'> | undefined): ArtistInformation {
        if (track == undefined) {
            return ArtistInformation.empty();
        }

        return this.artistInformationFactory.create(track.rawFirstArtist, '', '', '');
    }

    public async getArtistInformationAsync(track: Pick<TrackModel, 'rawFirstArtist'> | undefined): Promise<ArtistInformation> {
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

        // Biography and similar artists are looked up separately: either one can be missing while the other is available.
        let lookupFailed: boolean = false;
        let onlineArtist: OnlineArtist | undefined;

        try {
            onlineArtist = await this.downloadService.getArtistAsync(track.rawFirstArtist, this.translatorService.get('language-code'));
        } catch (e: unknown) {
            lookupFailed = true;
            this.logger.error(e, 'Could not get artist information', 'ArtistInformationService', 'getArtistInformationAsync');
        }

        artistInformation =
            onlineArtist == undefined ? this.getQuickArtistInformation(track) : await this.createArtistInformationAsync(onlineArtist);

        try {
            await this.addSimilarArtistsAsync(artistInformation, track.rawFirstArtist);
        } catch (e: unknown) {
            lookupFailed = true;
            this.logger.error(e, 'Could not get similar artists', 'ArtistInformationService', 'getArtistInformationAsync');
        }

        if (onlineArtist != undefined && !lookupFailed) {
            this.cachedArtistInformation = artistInformation;
        }

        return artistInformation;
    }

    private async createArtistInformationAsync(onlineArtist: OnlineArtist): Promise<ArtistInformation> {
        let artistImageUrl: string = '';

        try {
            artistImageUrl =
                (await this.onlineArtistImageGetter.getResizedArtistImageAsync(onlineArtist.name, onlineArtist.musicBrainzId, 300)) ?? '';
        } catch (e: unknown) {
            this.logger.error(e, 'Could not get artistImageUrl', 'ArtistInformationService', 'createArtistInformationAsync');
        }

        let biography: string = '';

        if (!StringUtils.isNullOrWhiteSpace(onlineArtist.biography)) {
            biography = this.removeUrlAndConvertLineBreaks(onlineArtist.biography);
        }

        return this.artistInformationFactory.create(onlineArtist.name, onlineArtist.url, artistImageUrl, biography, onlineArtist.source);
    }

    private async addSimilarArtistsAsync(artistInformation: ArtistInformation, artistName: string): Promise<void> {
        const similarArtists: OnlineSimilarArtist[] = await this.downloadService.getSimilarArtistsAsync(artistName);

        for (const similarArtist of similarArtists) {
            // Last.fm was so nice to break their artist image API. So we need to get images from elsewhere.
            let imageUrl: string = '';

            try {
                const musicBrainzId: string = StringUtils.isNullOrWhiteSpace(similarArtist.musicBrainzId)
                    ? await this.downloadService.getArtistMusicBrainzIdAsync(similarArtist.name)
                    : similarArtist.musicBrainzId;

                imageUrl = (await this.onlineArtistImageGetter.getArtistImageAsync(similarArtist.name, musicBrainzId)) ?? '';
            } catch (e: unknown) {
                this.logger.warn(
                    `Could not get image for similar artist '${similarArtist.name}': ${String(e)}`,
                    'ArtistInformationService',
                    'addSimilarArtistsAsync',
                );
            }

            artistInformation.addSimilarArtist(similarArtist.name, similarArtist.url, imageUrl, similarArtist.source);
        }
    }

    private removeUrlAndConvertLineBreaks(biography: string): string {
        // Removes the URL from the Biography content and converts line breaks to html breaks
        return biography
            .replace(/(<a.*$)/, '')
            .replace(/\n/g, '<br/>')
            .trim();
    }
}
