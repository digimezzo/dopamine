import { Theme } from '../theme/theme';
import { ThemeAuthor } from '../theme/theme-author';
import { ThemeCoreColors } from '../theme/theme-core-colors';
import { ThemeNeutralColors } from '../theme/theme-neutral-colors';
import { ThemeOptions } from '../theme/theme-options';
import { defaultDarkColors, defaultLightColors } from './default-neutral-colors';

export class AiryTheme {
    public static create(author: ThemeAuthor): Theme {
        const darkColors: ThemeNeutralColors = defaultDarkColors();

        darkColors.windowButtonIcon = '#4F667D';
        darkColors.hoveredItemBackground = 'rgba(255, 255, 255, 0.05)';
        darkColors.selectedItemBackground = 'rgba(255, 255, 255, 0.1)';
        darkColors.tabText = '#717A83';
        darkColors.selectedTabText = '#D3D7DB';
        darkColors.mainBackground = '#131415';
        darkColors.headerBackground = '#1A2129';
        darkColors.footerBackground = '#1A2129';
        darkColors.sidePaneBackground = '#161718';
        darkColors.primaryText = '#687078';
        darkColors.secondaryText = '#687078';
        darkColors.sliderBackground = '#9199A1';
        darkColors.sliderThumbBackground = '#027AD4';
        darkColors.albumCoverBackground = '#1E2022';
        darkColors.paneSeparators = 'transparent';
        darkColors.settingsSeparators = '#32363A';
        darkColors.contextMenuSeparators = '#32363A';
        darkColors.scrollBars = '#027AD4';
        darkColors.searchBox = '#151617';
        darkColors.searchBoxText = '#AEB4BA';
        darkColors.searchBoxIcon = '#AEB4BA';
        darkColors.dialogBackground = '#101112';

        const lightColors: ThemeNeutralColors = defaultLightColors();

        lightColors.windowButtonIcon = '#000';
        lightColors.hoveredItemBackground = '#E9EEF7';
        lightColors.selectedItemBackground = '#E2E8F4';
        lightColors.tabText = '#027AD4';
        lightColors.selectedTabText = '#000';
        lightColors.mainBackground = '#F0F3F9';
        lightColors.headerBackground = '#F0F3F9';
        lightColors.footerBackground = '#F0F3F9';
        lightColors.sidePaneBackground = '#F0F3F9';
        lightColors.primaryText = '#000';
        lightColors.secondaryText = '#027AD4';
        lightColors.sliderBackground = '#027AD4';
        lightColors.sliderThumbBackground = '#027AD4';
        lightColors.albumCoverBackground = '#FAFBFE';
        lightColors.paneSeparators = '#DBE2F1';
        lightColors.settingsSeparators = '#DBE2F1';
        lightColors.contextMenuSeparators = '#DBE2F1';
        lightColors.scrollBars = '#027AD4';
        lightColors.searchBox = '#fff';
        lightColors.searchBoxText = '#000';
        lightColors.searchBoxIcon = '#000';
        lightColors.dialogBackground = '#F0F3F9';

        const options: ThemeOptions = new ThemeOptions(false);

        return new Theme('Airy', author, new ThemeCoreColors('#027AD4', '#49CDFC', '#027AD4'), darkColors, lightColors, options);
    }
}
