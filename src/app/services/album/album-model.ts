import { Constants } from '../../common/application/constants';
import { DataDelimiter } from '../../data/data-delimiter';
import { AlbumData } from '../../data/entities/album-data';
import { StringUtils } from '../../common/utils/string-utils';
import { TranslatorServiceBase } from '../translator/translator.service.base';
import { ISelectable } from '../../ui/interfaces/i-selectable';
import { ApplicationPaths } from '../../common/application/application-paths';

export class AlbumModel implements ISelectable {
    public constructor(
        private albumData: AlbumData,
        private translatorService: TranslatorServiceBase,
        private applicationPaths: ApplicationPaths,
    ) {}

    public isSelected: boolean = false;
    public showYear: boolean = false;
    public yearHeader: string = '';

    public get folderPath(): string {
        const path = this.albumData.representativeTrackPath ?? '';
        const separator = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
        if (separator <= 0 || separator === path.length - 1 || (separator === 2 && path[1] === ':')) {
            return '';
        }

        return path.slice(0, separator);
    }

    public get folderName(): string {
        const folder = this.folderPath;
        return folder.slice(Math.max(folder.lastIndexOf('/'), folder.lastIndexOf('\\')) + 1);
    }

    public get artworkPath(): string {
        if (StringUtils.isNullOrWhiteSpace(this.albumData.artworkId)) {
            return Constants.emptyImage;
        }

        return 'file:///' + this.applicationPaths.coverArtFullPath(this.albumData.artworkId!);
    }

    public get artworkId(): string | undefined {
        return this.albumData.artworkId;
    }

    public set artworkId(value: string | undefined) {
        this.albumData.artworkId = value;
    }

    public get albumArtist(): string {
        const albumArtists = DataDelimiter.fromDelimitedString(this.albumData.albumArtists);

        if (!DataDelimiter.isUnknownValue(albumArtists)) {
            return albumArtists[0];
        }

        const trackArtists = DataDelimiter.fromDelimitedString(this.albumData.artists);

        if (!DataDelimiter.isUnknownValue(trackArtists)) {
            return trackArtists[0];
        }

        return this.translatorService.get(Constants.unknownArtist);
    }

    public get albumTitle(): string {
        if (StringUtils.isNullOrWhiteSpace(this.albumData.albumTitle)) {
            return this.translatorService.get(Constants.unknownTitle);
        }

        return this.albumData.albumTitle!;
    }

    public get year(): number {
        return this.albumData.year ?? 0;
    }

    public get genres(): string[] {
        const genres = DataDelimiter.fromDelimitedString(this.albumData.genres);

        if (DataDelimiter.isUnknownValue(genres)) {
            return [this.translatorService.get(Constants.unknownGenre)];
        }

        return genres;
    }

    public get albumKey(): string {
        return this.albumData.albumKey ?? '';
    }

    public get dateAddedInTicks(): number {
        return this.albumData.dateAdded ?? 0;
    }

    public get dateFileCreatedInTicks(): number {
        return this.albumData.dateFileCreated ?? 0;
    }

    public get dateLastPlayedInTicks(): number {
        return this.albumData.dateLastPlayed ?? 0;
    }

    public get totalDuration(): number {
        return this.albumData.totalDuration ?? 0;
    }

    public get playCount(): number {
        return this.albumData.playCount ?? 0;
    }
}
