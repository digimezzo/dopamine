import { IMock, It, Mock } from 'typemoq';
import { FileAccessBase } from '../../../../common/io/file-access.base';
import { Logger } from '../../../../common/logger';
import { AudioPropertiesReader } from '../../../../common/metadata/audio-properties-reader';
import { TrackModel } from '../../../../services/track/track-model';
import { TranslatorServiceBase } from '../../../../services/translator/translator.service.base';
import { TrackInformationDialogComponent } from './track-information-dialog.component';

jest.mock('../../../../common/metadata/audio-properties-reader', () => ({ AudioPropertiesReader: class {} }));

describe('TrackInformationDialogComponent', () => {
    let readerMock: IMock<AudioPropertiesReader>;
    let fileAccessMock: IMock<FileAccessBase>;
    let translatorServiceMock: IMock<TranslatorServiceBase>;
    let loggerMock: IMock<Logger>;

    function createComponent(): TrackInformationDialogComponent {
        return new TrackInformationDialogComponent(
            { path: '/music/song.flac' } as TrackModel,
            readerMock.object,
            fileAccessMock.object,
            translatorServiceMock.object,
            loggerMock.object,
        );
    }

    beforeEach(() => {
        readerMock = Mock.ofType<AudioPropertiesReader>();
        fileAccessMock = Mock.ofType<FileAccessBase>();
        translatorServiceMock = Mock.ofType<TranslatorServiceBase>();
        loggerMock = Mock.ofType<Logger>();
        fileAccessMock.setup((x) => x.getFileName(It.isAny())).returns(() => 'song.flac');
        fileAccessMock.setup((x) => x.getDirectoryPath(It.isAny())).returns(() => '/music');
        fileAccessMock.setup((x) => x.getFileExtension(It.isAny())).returns(() => '.flac');
        fileAccessMock.setup((x) => x.getFileSizeInBytes(It.isAny())).returns(() => 3 * 1024 * 1024);
        translatorServiceMock.setup((x) => x.get(It.isAny())).returns((key: string) => key);
    });

    it('should show the file and audio properties', async () => {
        readerMock
            .setup((x) => x.readAsync('/music/song.flac'))
            .returns(() =>
                Promise.resolve({
                    codec: 'FLAC',
                    bitRate: 912,
                    sampleRate: 44100,
                    bitsPerSample: 16,
                    numberOfChannels: 2,
                    durationInMilliseconds: 61000,
                    lossless: true,
                }),
            );
        const component: TrackInformationDialogComponent = createComponent();

        await component.ngOnInit();

        expect(component.rows.map((x) => x.value)).toEqual([
            'song.flac',
            '/music',
            'FLAC',
            '3.0 mega-bytes',
            'FLAC',
            'lossless',
            '1:01',
            '912 kbps',
            '44.1 kHz',
            '16 bit',
            'stereo',
        ]);
    });

    it('should show only the file properties if the audio cannot be read', async () => {
        readerMock.setup((x) => x.readAsync(It.isAny())).returns(() => Promise.reject(new Error('Broken file')));
        const component: TrackInformationDialogComponent = createComponent();

        await component.ngOnInit();

        expect(component.rows.map((x) => x.label)).toEqual(['file-name', 'location', 'file-type', 'file-size']);
    });
});
