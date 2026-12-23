import { Theme } from '../theme/theme';
import { ThemeAuthor } from '../theme/theme-author';
import { ThemeCoreColors } from '../theme/theme-core-colors';
import { ThemeNeutralColors } from '../theme/theme-neutral-colors';
import { ThemeOptions } from '../theme/theme-options';

export class NeonTheme {
    public static create(author: ThemeAuthor): Theme {
        const darkColors: ThemeNeutralColors = new ThemeNeutralColors(
            '#7B91A8',
            'rgba(255, 43, 214, 0.12)',
            'rgba(255, 43, 214, 0.24)',
            '#9A86B8',
            '#F1F7FF',
            '#0B0F14',
            '#101720',
            '#101720',
            '#0E141C',
            '#EAF6FF',
            '#8295A8',
            '#263342',
            '#00E5FF',
            '#182330',
            'rgba(0, 229, 255, 0.22)',
            'rgba(120, 160, 190, 0.16)',
            '#263342',
            '#263342',
            '#FF2BD6',
            '#17232F',
            '#EAF6FF',
            '#FF2BD6',
            '#101720',
            '#061116',
            '#30243A',
            '#EAF6FF',
            '#0B0F14',
            'rgba(255, 43, 214, 0.42)',
            '#FFFFFF',
        );

        const lightColors: ThemeNeutralColors = new ThemeNeutralColors(
            '#536A80',
            'rgba(210, 30, 160, 0.10)',
            'rgba(210, 30, 160, 0.18)',
            '#78618F',
            '#101720',
            '#F2F7FA',
            '#E2EDF3',
            '#E2EDF3',
            '#EAF2F6',
            '#142330',
            '#536A80',
            '#D5E2EA',
            '#008FA8',
            '#DDE8EF',
            'rgba(0, 143, 168, 0.22)',
            'rgba(65, 95, 120, 0.16)',
            '#D0DDE5',
            '#D0DDE5',
            '#C51B9B',
            '#D5E2EA',
            '#142330',
            '#C51B9B',
            '#F7FAFC',
            '#FFFFFF',
            '#EADCEB',
            '#142330',
            '#142330',
            'rgba(197, 27, 155, 0.34)',
            '#FFFFFF',
        );

        return new Theme('Neon', author, new ThemeCoreColors('#00E5FF', '#FF2BD6', '#00E5FF'), darkColors, lightColors, new ThemeOptions(true));
    }
}
