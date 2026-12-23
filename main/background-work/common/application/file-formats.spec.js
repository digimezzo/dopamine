const { FileFormats } = require('./file-formats');
const { FileFormats: AppFileFormats } = require('../../../../src/app/common/application/file-formats');

describe('FileFormats', () => {
    it('should index the audio files which the app can play', () => {
        expect(FileFormats.supportedAudioExtensions).toEqual(AppFileFormats.supportedAudioExtensions);
    });
});
