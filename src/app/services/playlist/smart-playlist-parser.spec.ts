import { IMock, Mock, Times } from 'typemoq';
import { FileAccessBase } from '../../common/io/file-access.base';
import { SmartPlaylistDefinition, SmartPlaylistParser } from './smart-playlist-parser';

describe('SmartPlaylistParser', () => {
    let fileAccessMock: IMock<FileAccessBase>;
    let parser: SmartPlaylistParser;

    beforeEach(() => {
        fileAccessMock = Mock.ofType<FileAccessBase>();
        parser = new SmartPlaylistParser(fileAccessMock.object);
    });

    describe('parse', () => {
        it('should parse bpm rules from dspl payload', () => {
            // Arrange
            const playlistPath = '/home/user/Music/Playlists/Fast songs.dspl';
            const dsplContent = `<?xml version="1.0" encoding="utf-8"?>
<smartplaylist>
  <name>Fast songs</name>
  <match>all</match>
  <limit type="songs">25</limit>
  <rule field="bpm" operator="greaterthan">120</rule>
  <rule field="genre" operator="contains">Rock</rule>
</smartplaylist>`;

            fileAccessMock.setup((x) => x.getFileContentAsString(playlistPath)).returns(() => dsplContent);

            // Act
            const definition: SmartPlaylistDefinition = parser.parse(playlistPath);

            // Assert
            expect(definition.name).toBe('Fast songs');
            expect(definition.match).toBe('all');
            expect(definition.limitType).toBe('songs');
            expect(definition.limitValue).toBe(25);
            expect(definition.rules.length).toBe(2);
            expect(definition.rules[0]).toEqual({ field: 'bpm', operator: 'greaterthan', value: '120' });
            expect(definition.rules[1]).toEqual({ field: 'genre', operator: 'contains', value: 'Rock' });
            fileAccessMock.verify((x) => x.getFileContentAsString(playlistPath), Times.once());
        });

        it('should preserve numeric-looking rule values and playlist names verbatim', () => {
            const playlistPath = '/home/user/Music/Playlists/007.dspl';
            const dsplContent = `<?xml version="1.0" encoding="utf-8"?>
<smartplaylist>
  <name>007</name>
  <match>any</match>
  <limit type="songs">10</limit>
  <rule field="title" operator="is">007</rule>
  <rule field="title" operator="contains">1e5</rule>
</smartplaylist>`;

            fileAccessMock.setup((x) => x.getFileContentAsString(playlistPath)).returns(() => dsplContent);

            const definition: SmartPlaylistDefinition = parser.parse(playlistPath);

            expect(definition.name).toBe('007');
            expect(definition.limitValue).toBe(10);
            expect(definition.rules[0]).toEqual({ field: 'title', operator: 'is', value: '007' });
            expect(definition.rules[1]).toEqual({ field: 'title', operator: 'contains', value: '1e5' });
        });
    });
});
