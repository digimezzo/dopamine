import { TrackModel } from '../track/track-model';
import { ArtistInformation } from './artist-information';

export abstract class ArtistInformationServiceBase {
    public abstract getQuickArtistInformation(track: Pick<TrackModel, 'rawFirstArtist'> | undefined): ArtistInformation;
    public abstract getArtistInformationAsync(track: Pick<TrackModel, 'rawFirstArtist'> | undefined): Promise<ArtistInformation>;
}
