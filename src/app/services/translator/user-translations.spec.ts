import { HttpClient } from '@angular/common/http';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { of, throwError } from 'rxjs';
import { DesktopBase } from '../../common/io/desktop.base';
import { FileAccessBase } from '../../common/io/file-access.base';
import { UserTranslations } from './user-translations';

describe('UserTranslations', () => {
    let applicationDirectory: string;
    let bundledDirectory: string;
    let translations: UserTranslations;
    let http: { get: jest.Mock };

    beforeEach(() => {
        applicationDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'dopamine-translations-'));
        bundledDirectory = path.join(applicationDirectory, 'bundled');
        fs.mkdirSync(bundledDirectory);
        http = { get: jest.fn().mockReturnValue(of({ hello: 'bundled' })) };
        const desktop = {
            getApplicationDataDirectory: () => applicationDirectory,
            getBundledTranslationsDirectory: () => bundledDirectory,
        } as DesktopBase;
        const fileAccess = {
            combinePath: (pieces: string[]) => path.join(...pieces),
            createFullDirectoryPathIfDoesNotExist: (directory: string) => fs.mkdirSync(directory, { recursive: true }),
            getFilesInDirectory: (directory: string) =>
                fs
                    .readdirSync(directory)
                    .map((file) => path.join(directory, file))
                    .filter((file) => fs.statSync(file).isFile()),
            getFileName: (file: string) => path.basename(file),
            getFileNameWithoutExtension: (file: string) => path.basename(file, path.extname(file)),
            getFileContentAsString: (file: string) => fs.readFileSync(file, 'utf8'),
            writeToFile: (file: string, text: string) => fs.writeFileSync(file, text),
            pathExists: (file: string) => fs.existsSync(file),
            copyFile: (source: string, destination: string) => fs.copyFileSync(source, destination),
        } as FileAccessBase;
        translations = new UserTranslations(http as unknown as HttpClient, desktop, fileAccess);
    });

    afterEach(() => {
        fs.rmSync(applicationDirectory, { recursive: true, force: true });
    });

    it('creates the translations directory and discovers JSON language names', () => {
        expect(translations.getLanguages()).toEqual([]);
        expect(fs.existsSync(translations.directoryPath)).toBe(true);

        fs.writeFileSync(
            path.join(translations.directoryPath, 'xx.json'),
            JSON.stringify({ 'language-name-english': 'Test language', 'language-name-localized': 'Local name', hello: 'custom' }),
        );
        fs.writeFileSync(path.join(translations.directoryPath, 'notes.txt'), 'not a translation');

        expect(translations.getLanguages()).toEqual([
            expect.objectContaining({ code: 'xx', englishName: 'Test language', localizedName: 'Local name', showEnglishName: false }),
        ]);
    });

    it('keeps the instructions up to date and does not list them as a language', () => {
        expect(translations.getLanguages()).toEqual([]);

        const instructionsPath = path.join(translations.directoryPath, 'README.txt');
        expect(fs.readFileSync(instructionsPath, 'utf8')).toContain('en.json');

        fs.writeFileSync(instructionsPath, 'instructions of an older version');
        translations.getLanguages();

        expect(fs.readFileSync(instructionsPath, 'utf8')).toContain('en.json');
        expect(fs.readFileSync(instructionsPath, 'utf8')).not.toBe('instructions of an older version');
    });

    it('discovers bundled languages and shows the English name for names in other scripts', () => {
        fs.writeFileSync(
            path.join(bundledDirectory, 'de.json'),
            JSON.stringify({ 'language-name-english': 'German', 'language-name-localized': 'Deutsch' }),
        );
        fs.writeFileSync(
            path.join(bundledDirectory, 'vi.json'),
            JSON.stringify({ 'language-name-english': 'Vietnamese', 'language-name-localized': 'Tiếng Việt' }),
        );
        fs.writeFileSync(
            path.join(bundledDirectory, 'ja-JP.json'),
            JSON.stringify({ 'language-name-english': 'Japanese', 'language-name-localized': '日本語' }),
        );
        fs.writeFileSync(path.join(bundledDirectory, 'notes.txt'), 'not a translation');

        const languages = translations.getBundledLanguages();

        expect(languages.map((language) => [language.code, language.englishName, language.showEnglishName]).sort()).toEqual([
            ['de', 'German', false],
            ['ja-JP', 'Japanese', true],
            ['vi', 'Vietnamese', false],
        ]);
    });

    it('uses the code as name for a user language without language names', () => {
        translations.getLanguages();
        fs.writeFileSync(path.join(translations.directoryPath, 'xx.json'), JSON.stringify({ hello: 'custom' }));

        expect(translations.getLanguages()).toEqual([
            expect.objectContaining({ code: 'xx', englishName: 'xx', localizedName: 'xx', showEnglishName: false }),
        ]);
    });

    it('loads user JSON instead of a bundled language with the same code', async () => {
        translations.getLanguages();
        fs.writeFileSync(path.join(translations.directoryPath, 'en.json'), JSON.stringify({ hello: 'custom' }));

        expect(await translations.getTranslation('en').toPromise()).toEqual({ hello: 'custom' });
    });

    it('fills in keys missing from user JSON with bundled translations', async () => {
        http.get.mockReturnValue(of({ hello: 'bundled', added: 'new key' }));
        translations.getLanguages();
        fs.writeFileSync(path.join(translations.directoryPath, 'en.json'), JSON.stringify({ hello: 'custom' }));

        expect(await translations.getTranslation('en').toPromise()).toEqual({ hello: 'custom', added: 'new key' });
    });

    it('loads user JSON for a language without a bundled translation', async () => {
        http.get.mockReturnValue(throwError(() => new Error('404')));
        translations.getLanguages();
        fs.writeFileSync(path.join(translations.directoryPath, 'xx.json'), JSON.stringify({ hello: 'custom' }));

        expect(await translations.getTranslation('xx').toPromise()).toEqual({ hello: 'custom' });
    });

    it('ignores malformed files and falls back to bundled translations', async () => {
        translations.getLanguages();
        fs.writeFileSync(path.join(translations.directoryPath, 'en.json'), '{broken');

        expect(translations.getLanguages()).toEqual([]);
        expect(await translations.getTranslation('en').toPromise()).toEqual({ hello: 'bundled' });
        expect(http.get).toHaveBeenCalledWith('./assets/i18n/en.json');
    });
});
