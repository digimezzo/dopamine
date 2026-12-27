import { DefaultThemesCreator } from './default-themes-creator';
import { Theme } from './theme/theme';

describe('DefaultThemesCreator', () => {
    describe('constructor', () => {
        it('should create', () => {
            // Arrange

            // Act
            const defaultThemesCreator: DefaultThemesCreator = new DefaultThemesCreator();

            // Assert
            expect(defaultThemesCreator).toBeDefined();
        });
    });

    describe('createAllThemes', () => {
        it('should create all default themes', () => {
            // Arrange
            const defaultThemesCreator: DefaultThemesCreator = new DefaultThemesCreator();

            // Act
            const defaultThemes: Theme[] = defaultThemesCreator.createAllThemes();

            // Assert
            expect(defaultThemes.length).toEqual(13);
            expect(defaultThemes[0].name).toEqual('Dopamine');
            expect(defaultThemes[1].name).toEqual('Adwaita');
            expect(defaultThemes[2].name).toEqual('Zune');
            expect(defaultThemes[3].name).toEqual('Beats');
            expect(defaultThemes[4].name).toEqual('Naughty');
            expect(defaultThemes[5].name).toEqual('Ubuntu');
            expect(defaultThemes[6].name).toEqual('Manjaro');
            expect(defaultThemes[7].name).toEqual('Palenight');
            expect(defaultThemes[8].name).toEqual('Catppuccin');
            expect(defaultThemes[9].name).toEqual('Dracula');
            expect(defaultThemes[10].name).toEqual('Kadbury');
            expect(defaultThemes[11]).toMatchObject({
                name: 'Neon',
                author: { name: 'Johnny Scumbag' },
                coreColors: { primaryColor: '#00E5FF', secondaryColor: '#FF2BD6', accentColor: '#00E5FF' },
                darkColors: {
                    windowButtonIcon: '#7B91A8',
                    hoveredItemBackground: 'rgba(255, 43, 214, 0.12)',
                    selectedItemBackground: 'rgba(255, 43, 214, 0.24)',
                    tabText: '#9A86B8',
                    selectedTabText: '#F1F7FF',
                    mainBackground: '#0B0F14',
                    headerBackground: '#101720',
                    footerBackground: '#101720',
                    sidePaneBackground: '#0E141C',
                    primaryText: '#EAF6FF',
                    secondaryText: '#8295A8',
                    sliderBackground: '#263342',
                    sliderThumbBackground: '#00E5FF',
                    albumCoverBackground: '#182330',
                    headerSeparator: 'rgba(0, 229, 255, 0.22)',
                    paneSeparators: 'rgba(120, 160, 190, 0.16)',
                    settingsSeparators: '#263342',
                    contextMenuSeparators: '#263342',
                    scrollBars: '#FF2BD6',
                    searchBox: '#17232F',
                    searchBoxText: '#EAF6FF',
                    searchBoxIcon: '#FF2BD6',
                    dialogBackground: '#101720',
                    primaryButtonText: '#061116',
                    secondaryButtonBackground: '#30243A',
                    secondaryButtonText: '#EAF6FF',
                    tooltipText: '#0B0F14',
                    buttonBorder: 'rgba(255, 43, 214, 0.42)',
                    highlightForeground: '#FFFFFF',
                },
                lightColors: {
                    windowButtonIcon: '#536A80',
                    hoveredItemBackground: 'rgba(210, 30, 160, 0.10)',
                    selectedItemBackground: 'rgba(210, 30, 160, 0.18)',
                    tabText: '#78618F',
                    selectedTabText: '#101720',
                    mainBackground: '#F2F7FA',
                    headerBackground: '#E2EDF3',
                    footerBackground: '#E2EDF3',
                    sidePaneBackground: '#EAF2F6',
                    primaryText: '#142330',
                    secondaryText: '#536A80',
                    sliderBackground: '#D5E2EA',
                    sliderThumbBackground: '#008FA8',
                    albumCoverBackground: '#DDE8EF',
                    headerSeparator: 'rgba(0, 143, 168, 0.22)',
                    paneSeparators: 'rgba(65, 95, 120, 0.16)',
                    settingsSeparators: '#D0DDE5',
                    contextMenuSeparators: '#D0DDE5',
                    scrollBars: '#C51B9B',
                    searchBox: '#D5E2EA',
                    searchBoxText: '#142330',
                    searchBoxIcon: '#C51B9B',
                    dialogBackground: '#F7FAFC',
                    primaryButtonText: '#FFFFFF',
                    secondaryButtonBackground: '#EADCEB',
                    secondaryButtonText: '#142330',
                    tooltipText: '#142330',
                    buttonBorder: 'rgba(197, 27, 155, 0.34)',
                    highlightForeground: '#FFFFFF',
                },
                options: { centerAlbumInfoText: true },
            });
            expect(defaultThemes[12]).toMatchObject({
                name: 'Airy',
                coreColors: { primaryColor: '#027AD4', secondaryColor: '#49CDFC', accentColor: '#027AD4' },
                darkColors: { mainBackground: '#131415' },
                lightColors: { mainBackground: '#F0F3F9' },
                options: { centerAlbumInfoText: false },
            });
        });
    });
});
