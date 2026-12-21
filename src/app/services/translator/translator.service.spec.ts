import { Subscription } from 'rxjs';
import { IMock, Mock, Times } from 'typemoq';
import { Language } from '../../common/application/language';
import { SettingsBase } from '../../common/settings/settings.base';
import { TranslatorService } from './translator.service';
import { TranslateServiceProxyBase } from '../../common/io/translate-service-proxy.base';
import { UserTranslations } from './user-translations';

describe('TranslatorService', () => {
    let translateServiceProxyMock: IMock<TranslateServiceProxyBase>;
    let settingsMock: IMock<SettingsBase>;
    let userTranslationsMock: IMock<UserTranslations>;
    let userLanguages: Language[];
    let bundledLanguages: Language[];

    beforeEach(() => {
        userTranslationsMock = Mock.ofType<UserTranslations>();
        userLanguages = [];
        bundledLanguages = [
            new Language('de', 'German', 'Deutsch', false),
            new Language('fr', 'French', 'Français', false),
            new Language('en', 'English', 'English', false),
            new Language('ru', 'Russian', 'Русский', true),
        ];
        userTranslationsMock.setup((x) => x.getLanguages()).returns(() => userLanguages);
        userTranslationsMock.setup((x) => x.getBundledLanguages()).returns(() => bundledLanguages);
        translateServiceProxyMock = Mock.ofType<TranslateServiceProxyBase>();
        translateServiceProxyMock
            .setup((x) => x.get('welcome-to-dopamine', undefined))
            .returns(() => Promise.resolve('Welcome to Dopamine'));
        translateServiceProxyMock.setup((x) => x.instant('welcome-to-dopamine', undefined)).returns(() => 'Welcome to Dopamine');
        translateServiceProxyMock
            .setup((x) =>
                x.get('tracks-added', {
                    numberOfAddedTracks: 3,
                }),
            )
            .returns(() => Promise.resolve('3 tracks added'));
        translateServiceProxyMock
            .setup((x) =>
                x.instant('tracks-added', {
                    numberOfAddedTracks: 3,
                }),
            )
            .returns(() => '3 tracks added');

        settingsMock = Mock.ofType<SettingsBase>();
        settingsMock.setup((x) => x.defaultLanguage).returns(() => 'en');
        settingsMock.setup((x) => x.language).returns(() => 'fr');
    });

    const flushPromises = () => new Promise(process.nextTick);

    function createService(): TranslatorService {
        return new TranslatorService(translateServiceProxyMock.object, settingsMock.object, userTranslationsMock.object);
    }

    describe('constructor', () => {
        it('should create', () => {
            // Arrange, Act
            const service: TranslatorService = createService();

            // Assert
            expect(service).toBeDefined();
        });

        it('should define languageChanged$', () => {
            // Arrange, Act
            const service: TranslatorService = createService();

            // Assert
            expect(service.languageChanged$).toBeDefined();
        });

        it('should set the default language', () => {
            // Arrange, Act
            createService();

            // Assert
            translateServiceProxyMock.verify((x) => x.setDefaultLang('en'), Times.once());
        });

        it('should sort languages by localized name, or by English name when the localized name is not readable', () => {
            const service: TranslatorService = createService();

            expect(service.languages.map((language) => language.code)).toEqual(['de', 'en', 'fr', 'ru']);
        });

        it('should sort a language by its localized name when it is readable', () => {
            bundledLanguages.push(new Language('es', 'Spanish', 'Español', false), new Language('cs', 'Czech', 'Čeština', false));
            const service: TranslatorService = createService();

            expect(service.languages.map((language) => language.code)).toEqual(['cs', 'de', 'en', 'es', 'fr', 'ru']);
        });

        it('should include user languages and let them replace bundled languages with the same code', () => {
            const customLanguage = new Language('xx', 'Gamma', 'Gamma', false);
            const overriddenEnglish = new Language('en', 'My English', 'My English', false);
            userLanguages = [customLanguage, overriddenEnglish];
            const service = createService();

            expect(service.languages.map((language) => language.code)).toEqual(['de', 'fr', 'xx', 'en', 'ru']);
            expect(service.languages.find((language) => language.code === 'en')).toBe(overriddenEnglish);

            userLanguages = [];
            service.refreshLanguages();
            expect(service.languages.map((language) => language.code)).toEqual(['de', 'en', 'fr', 'ru']);
        });

        it('should fall back to English when no languages can be found', () => {
            bundledLanguages = [];
            const service = createService();

            expect(service.languages.map((language) => language.code)).toEqual(['en']);
        });
    });

    describe('selectedLanguage', () => {
        it('should return the language that corresponds to language code in settings', () => {
            // Arrange
            const expectedLanguage: Language = bundledLanguages.find((x) => x.code === 'fr')!;
            const service: TranslatorService = createService();

            // Act
            const returnedLanguage: Language = service.selectedLanguage;

            // Assert
            expect(returnedLanguage).toEqual(expectedLanguage);
        });

        it('should save selected language to settings', () => {
            // Arrange
            const settingsStub: any = { defaultLanguage: 'en', language: 'fr' };
            const service: TranslatorService = new TranslatorService(
                translateServiceProxyMock.object,
                settingsStub,
                userTranslationsMock.object,
            );
            const germanLanguage: Language = new Language('de', 'German', 'Deutch', false);

            // Act
            service.selectedLanguage = germanLanguage;

            // Assert
            expect(settingsStub.language).toEqual('de');
        });

        it('should apply language from settings', () => {
            // Arrange
            const settingsStub: any = { defaultLanguage: 'en', language: 'fr' };
            const service: TranslatorService = new TranslatorService(
                translateServiceProxyMock.object,
                settingsStub,
                userTranslationsMock.object,
            );
            const germanLanguage: Language = new Language('de', 'German', 'Deutch', false);

            // Act
            service.selectedLanguage = germanLanguage;

            // Assert
            translateServiceProxyMock.verify((x) => x.use('de'), Times.once());
        });

        it('should notify that language has changed', async () => {
            // Arrange
            const settingsStub: any = { defaultLanguage: 'en', language: 'fr' };
            const service: TranslatorService = new TranslatorService(
                translateServiceProxyMock.object,
                settingsStub,
                userTranslationsMock.object,
            );
            const germanLanguage: Language = new Language('de', 'German', 'Deutch', false);

            const subscription: Subscription = new Subscription();
            let languageChangedReceived: boolean = false;

            subscription.add(
                service.languageChanged$.subscribe(() => {
                    languageChangedReceived = true;
                }),
            );

            // Act
            service.selectedLanguage = germanLanguage;
            await flushPromises();

            // Assert
            expect(languageChangedReceived).toBeTruthy();
        });
    });

    describe('getAsync', () => {
        it('should get language text when no parameters are specified', async () => {
            // Arrange
            const service: TranslatorService = createService();

            // Act
            const translatedText: string = await service.getAsync('welcome-to-dopamine');

            // Assert
            expect(translatedText).toEqual('Welcome to Dopamine');
        });

        it('should get language text when parameters are specified', async () => {
            // Arrange
            const service: TranslatorService = createService();

            // Act
            const translatedText: string = await service.getAsync('tracks-added', {
                numberOfAddedTracks: 3,
            });

            // Assert
            expect(translatedText).toEqual('3 tracks added');
        });
    });

    describe('get', () => {
        it('should get language text when no parameters are specified', () => {
            // Arrange
            const service: TranslatorService = createService();

            // Act
            const translatedText: string = service.get('welcome-to-dopamine');

            // Assert
            expect(translatedText).toEqual('Welcome to Dopamine');
        });

        it('should get language text when parameters are specified', () => {
            // Arrange
            const service: TranslatorService = createService();

            // Act
            const translatedText: string = service.get('tracks-added', {
                numberOfAddedTracks: 3,
            });

            // Assert
            expect(translatedText).toEqual('3 tracks added');
        });
    });
});
