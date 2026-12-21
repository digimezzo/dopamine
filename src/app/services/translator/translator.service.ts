import { Injectable } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { Language } from '../../common/application/language';
import { PromiseUtils } from '../../common/utils/promise-utils';
import { TranslatorServiceBase } from './translator.service.base';
import { TranslateServiceProxyBase } from '../../common/io/translate-service-proxy.base';
import { SettingsBase } from '../../common/settings/settings.base';
import { UserTranslations } from './user-translations';

@Injectable()
export class TranslatorService implements TranslatorServiceBase {
    private languageChanged: Subject<void> = new Subject();

    public constructor(
        private translateServiceProxy: TranslateServiceProxyBase,
        private settings: SettingsBase,
        private userTranslations: UserTranslations,
    ) {
        this.translateServiceProxy.setDefaultLang(this.settings.defaultLanguage);
        this.refreshLanguages();
    }

    public languageChanged$: Observable<void> = this.languageChanged.asObservable();

    public languages: Language[] = [];

    public get translationsDirectoryPath(): string {
        return this.userTranslations.directoryPath;
    }

    public compareLanguages(first: Language, second: Language): boolean {
        return first?.code === second?.code;
    }

    public refreshLanguages(): void {
        // A file in the custom directory replaces the bundled language with the same code
        const languagesByCode = new Map<string, Language>();
        for (const language of [...this.userTranslations.getBundledLanguages(), ...this.userTranslations.getLanguages()]) {
            languagesByCode.set(language.code, language);
        }

        if (languagesByCode.size === 0) {
            languagesByCode.set('en', new Language('en', 'English', 'English', false));
        }

        // Sorted like the menu displays them: by localized name, or by English name when the localized name is hard to read
        const sortName = (language: Language): string => (language.showEnglishName ? language.englishName : language.localizedName);
        this.languages = [...languagesByCode.values()].sort((first, second) => sortName(first).localeCompare(sortName(second), 'en'));
    }

    public get selectedLanguage(): Language {
        return this.languages.find((x) => x.code === this.settings.language)!;
    }

    public set selectedLanguage(v: Language) {
        this.settings.language = v.code;
        PromiseUtils.noAwait(this.applyLanguage());
    }

    public async applyLanguage(): Promise<void> {
        await this.translateServiceProxy.use(this.settings.language);
        this.languageChanged.next();
    }

    public async getAsync(key: string | Array<string>, interpolateParams?: object): Promise<string> {
        return await this.translateServiceProxy.get(key, interpolateParams);
    }

    public get(key: string | Array<string>, interpolateParams?: object): string {
        return this.translateServiceProxy.instant(key, interpolateParams);
    }
}
