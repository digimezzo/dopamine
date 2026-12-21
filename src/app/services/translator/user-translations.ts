import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { TranslateLoader } from '@ngx-translate/core';
import { TranslateHttpLoader } from '@ngx-translate/http-loader';
import { forkJoin, Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { Language } from '../../common/application/language';
import { DesktopBase } from '../../common/io/desktop.base';
import { FileAccessBase } from '../../common/io/file-access.base';

@Injectable()
export class UserTranslations implements TranslateLoader {
    private readonly bundledLoader: TranslateHttpLoader;
    private bundledLanguages: Language[] | undefined;

    public constructor(
        http: HttpClient,
        private desktop: DesktopBase,
        private fileAccess: FileAccessBase,
    ) {
        this.bundledLoader = new TranslateHttpLoader(http, './assets/i18n/', '.json');
    }

    public get directoryPath(): string {
        return this.fileAccess.combinePath([this.desktop.getApplicationDataDirectory(), 'CustomTranslations']);
    }

    // Languages which come with Dopamine. Their files cannot change while the application runs.
    public getBundledLanguages(): Language[] {
        if (this.bundledLanguages == undefined) {
            try {
                this.bundledLanguages = this.readLanguages(this.desktop.getBundledTranslationsDirectory());
            } catch {
                return [];
            }
        }

        return this.bundledLanguages;
    }

    public getLanguages(): Language[] {
        this.fileAccess.createFullDirectoryPathIfDoesNotExist(this.directoryPath);
        this.updateInstructions();
        return this.readLanguages(this.directoryPath);
    }

    private readLanguages(directoryPath: string): Language[] {
        if (!this.fileAccess.pathExists(directoryPath)) {
            return [];
        }

        return this.fileAccess.getFilesInDirectory(directoryPath).flatMap((filePath) => {
            const fileName = this.fileAccess.getFileName(filePath);
            if (!/^[a-zA-Z0-9-]+\.json$/.test(fileName)) {
                return [];
            }

            try {
                const translation = JSON.parse(this.fileAccess.getFileContentAsString(filePath)) as Record<string, unknown>;
                if (translation == null || typeof translation !== 'object' || Array.isArray(translation)) {
                    return [];
                }

                return [this.createLanguage(this.fileAccess.getFileNameWithoutExtension(filePath), translation)];
            } catch {
                return [];
            }
        });
    }

    private createLanguage(code: string, translation: Record<string, unknown>): Language {
        const englishName = typeof translation['language-name-english'] === 'string' ? translation['language-name-english'] : code;
        const localizedName =
            typeof translation['language-name-localized'] === 'string' ? translation['language-name-localized'] : englishName;
        // Names in other scripts are hard to recognize, so the English name is shown next to them
        const showEnglishName = /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(localizedName);
        return new Language(code, englishName, localizedName, showEnglishName);
    }

    public getTranslation(code: string): Observable<Object> {
        if (!/^[a-zA-Z0-9-]+$/.test(code)) {
            return this.getBundledTranslation('en');
        }

        // English fills gaps, then the bundled language, then the user's own file
        return forkJoin([this.getBundledTranslation('en'), this.getBundledTranslation(code)]).pipe(
            map(([english, bundled]) => ({ ...english, ...bundled, ...this.getUserTranslation(code) })),
        );
    }

    private getBundledTranslation(code: string): Observable<Object> {
        return this.bundledLoader.getTranslation(code).pipe(catchError(() => of({})));
    }

    private getUserTranslation(code: string): Object {
        const filePath = this.fileAccess.combinePath([this.directoryPath, `${code}.json`]);

        if (this.fileAccess.pathExists(filePath)) {
            try {
                const translation: unknown = JSON.parse(this.fileAccess.getFileContentAsString(filePath));
                if (translation != null && typeof translation === 'object' && !Array.isArray(translation)) {
                    return translation;
                }
            } catch {}
        }

        return {};
    }

    private updateInstructions(): void {
        const instructionsPath = this.fileAccess.combinePath([this.directoryPath, 'README.txt']);
        // Rewritten when it differs, so that every Dopamine version shows its own up-to-date instructions
        try {
            if (
                this.fileAccess.pathExists(instructionsPath) &&
                this.fileAccess.getFileContentAsString(instructionsPath) === UserTranslations.instructions
            ) {
                return;
            }

            this.fileAccess.writeToFile(instructionsPath, UserTranslations.instructions);
        } catch {}
    }

    private static readonly instructions: string = [
        'Custom translations for Dopamine',
        '',
        'ADD A NEW LANGUAGE',
        '1. Download en.json (the English translation) from:',
        '   https://github.com/digimezzo/dopamine/blob/master/src/assets/i18n/en.json',
        '2. Save it in this folder under a new language code, for example xx.json.',
        '3. Translate the texts after the colons. Do not change the keys before the colons.',
        '4. Set "language-name-english" and "language-name-localized" so that your language gets a name in the language menu.',
        '5. Open the language menu in Dopamine. Your language is listed.',
        '',
        'EDIT A LANGUAGE THAT COMES WITH DOPAMINE',
        '1. Download the file of that language from:',
        '   https://github.com/digimezzo/dopamine/tree/master/src/assets/i18n',
        '2. Save it in this folder under the same name, for example vi.json or de.json.',
        '3. Edit the texts after the colons. Do not change the keys before the colons.',
        'The file in this folder takes precedence over the one that comes with Dopamine.',
        '',
        'NOTES',
        '- Files must be UTF-8 encoded JSON. A file with an error is ignored.',
        '- A text missing from your file falls back to the bundled language, then to English.',
        '- To see changes to the language that is currently selected, select another language and switch back.',
        '',
    ].join('\n');
}
