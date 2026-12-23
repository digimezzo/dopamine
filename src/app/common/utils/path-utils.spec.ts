import { PathUtils } from './path-utils';

describe('PathUtils', () => {
    describe('createPlayableAudioFilePath', () => {
        it('should escape %, # and ?', () => {
            // Arrange, Act
            const playableAudioFilePath: string = PathUtils.createPlayableAudioFilePath('/music/100% a%20b #1?.mp3');

            // Assert
            expect(playableAudioFilePath).toEqual('file:////music/100%25 a%2520b %231%3F.mp3');
        });
    });
});
