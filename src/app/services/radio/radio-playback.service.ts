import { Injectable, NgZone } from '@angular/core';
import { BehaviorSubject, Observable, Subject } from 'rxjs';
import { Logger } from '../../common/logger';
import { RadioPlayer, RadioPlayerStatus } from '../playback/audio-player/radio-player';
import { PlaylistResolver } from './playlist-resolver';
import { IcyMetadataReader } from './icy-metadata-reader';
import { RadioTitle } from './radio-title';
import { RadioBrowserClient } from './radio-browser-client';
import { RadioStationService } from './radio-station.service';
import { ListeningTimeRecorder } from './listening-time-recorder';
import { RadioStation } from '../../data/entities/radio-station';

const MAXIMUM_RECENT_TITLES = 20;

@Injectable({ providedIn: 'root' })
export class RadioPlaybackService {
    private readonly _status: BehaviorSubject<RadioPlayerStatus> = new BehaviorSubject<RadioPlayerStatus>('stopped');
    private _currentStation: RadioStation | undefined;
    private _currentTitle: RadioTitle | undefined;
    private _titles: RadioTitle[] = [];
    private readonly _titleChanged: Subject<void> = new Subject();
    private _requestId: number = 0;
    // The row of the current station, once it has played
    private _playedStationId: number | undefined;

    public constructor(
        private radioPlayer: RadioPlayer,
        private playlistResolver: PlaylistResolver,
        private icyMetadataReader: IcyMetadataReader,
        private logger: Logger,
        private zone: NgZone,
        private radioBrowserClient: RadioBrowserClient,
        private radioStationService: RadioStationService,
        private listeningTimeRecorder: ListeningTimeRecorder,
    ) {
        this.radioPlayer.status$.subscribe((status) => this._status.next(status));
        this.status$.subscribe((status) => {
            this.readTitles(status);
            this.recordPlay(status);
            this.recordListeningTime(status);
        });
        // Titles arrive from Node, outside of Angular. Without the zone, the screen would not update.
        this.icyMetadataReader.title$.subscribe((title) => this.zone.run(() => this.setTitle(title)));
    }

    public readonly status$: Observable<RadioPlayerStatus> = this._status.asObservable();

    public get currentTitle(): RadioTitle | undefined {
        return this._currentTitle;
    }

    // The earlier titles of the current station, newest first
    public get recentTitles(): RadioTitle[] {
        return this._currentTitle == undefined ? this._titles : this._titles.slice(1);
    }

    public readonly titleChanged$: Observable<void> = this._titleChanged.asObservable();

    public get status(): RadioPlayerStatus {
        return this._status.value;
    }

    public get currentStation(): RadioStation | undefined {
        return this._currentStation;
    }

    public get analyser(): AnalyserNode {
        return this.radioPlayer.analyser;
    }

    public async playAsync(station: RadioStation): Promise<void> {
        this.radioPlayer.stop();
        const requestId: number = ++this._requestId;
        if (station.sourceUrl !== this._currentStation?.sourceUrl) {
            this._titles = [];
        }

        this._currentStation = station;
        this._playedStationId = undefined;
        this._status.next('connecting');

        // Radio Browser ranks its stations by how often they are played. Playing does not wait for this.
        if (station.radioBrowserUuid !== '') {
            void this.radioBrowserClient.reportClickAsync(station.radioBrowserUuid);
        }

        let streamUrls: string[];

        try {
            streamUrls = await this.playlistResolver.resolveStreamUrlsAsync(station.sourceUrl);
        } catch (e: unknown) {
            if (requestId === this._requestId) {
                this.logger.error(e, `Could not get the streams of '${station.sourceUrl}'`, 'RadioPlaybackService', 'playAsync');
                this._status.next('failed');
            }

            return;
        }

        if (requestId === this._requestId) {
            await this.radioPlayer.playAsync(streamUrls);
        }
    }

    public stop(): void {
        this._requestId++;
        this.radioPlayer.stop();
    }

    public setVolume(linearVolume: number): void {
        this.radioPlayer.setVolume(linearVolume);
    }

    public async setAudioOutputDeviceAsync(deviceId: string): Promise<void> {
        await this.radioPlayer.setAudioOutputDeviceAsync(deviceId);
    }

    // Only stations which actually played, and not again after reconnecting
    private recordPlay(status: RadioPlayerStatus): void {
        if (status !== 'playing' || this._playedStationId != undefined || this._currentStation == undefined) {
            return;
        }

        try {
            this._playedStationId = this.radioStationService.markAsPlayed(this._currentStation);
        } catch (e: unknown) {
            this.logger.error(e, 'Could not remember the played station', 'RadioPlaybackService', 'recordPlay');
        }
    }

    private recordListeningTime(status: RadioPlayerStatus): void {
        if (status === 'playing' && this._playedStationId != undefined) {
            this.listeningTimeRecorder.start(this._playedStationId);
        } else {
            this.listeningTimeRecorder.stop();
        }
    }

    private setTitle(rawTitle: string): void {
        if (rawTitle === '') {
            this._currentTitle = undefined;
            this._titleChanged.next();
            return;
        }

        this._currentTitle = new RadioTitle(rawTitle);

        // After reconnecting, the station sends the same title again
        if (this._titles[0]?.rawTitle !== rawTitle) {
            this._titles = [this._currentTitle, ...this._titles].slice(0, MAXIMUM_RECENT_TITLES);
        }

        this._titleChanged.next();
    }

    private readTitles(status: RadioPlayerStatus): void {
        if (status === 'playing') {
            this.icyMetadataReader.start(this.radioPlayer.streamUrl);
        } else {
            this.icyMetadataReader.stop();
        }
    }
}
