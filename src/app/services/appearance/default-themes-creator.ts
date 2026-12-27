import { Injectable } from '@angular/core';
import { Theme } from './theme/theme';
import { ThemeAuthor } from './theme/theme-author';
import { AdwaitaTheme } from './themes/adwaita-theme';
import { AiryTheme } from './themes/airy-theme';
import { BeatsTheme } from './themes/beats-theme';
import { CatppuccinTheme } from './themes/catppuccin-theme';
import { DopamineTheme } from './themes/dopamine-theme';
import { DraculaTheme } from './themes/dracula-theme';
import { KadburyTheme } from './themes/kadbury-theme';
import { ManjaroTheme } from './themes/manjaro-theme';
import { NaughtyTheme } from './themes/naughty-theme';
import { NeonTheme } from './themes/neon-theme';
import { PalenightTheme } from './themes/palenight-theme';
import { UbuntuTheme } from './themes/ubuntu-theme';
import { ZuneTheme } from './themes/zune-theme';

@Injectable()
export class DefaultThemesCreator {
    private author: ThemeAuthor = new ThemeAuthor('Digimezzo', 'digimezzo@outlook.com');
    private blackSpiritsAuthor: ThemeAuthor = new ThemeAuthor('BlackSpirits', 'blackspirits@gmail.com');
    private fennyWorksAuthor: ThemeAuthor = new ThemeAuthor('FennyWorks', 'hello@fennyworks.com');
    private johnnyScumbagAuthor: ThemeAuthor = new ThemeAuthor('Johnny Scumbag', '');
    private unknownAuthor: ThemeAuthor = new ThemeAuthor('', '');

    public createAllThemes(): Theme[] {
        return [
            DopamineTheme.create(this.author),
            AdwaitaTheme.create(this.author),
            ZuneTheme.create(this.author),
            BeatsTheme.create(this.author),
            NaughtyTheme.create(this.author),
            UbuntuTheme.create(this.author),
            ManjaroTheme.create(this.author),
            PalenightTheme.create(this.author),
            CatppuccinTheme.create(this.blackSpiritsAuthor),
            DraculaTheme.create(this.blackSpiritsAuthor),
            KadburyTheme.create(this.fennyWorksAuthor),
            NeonTheme.create(this.johnnyScumbagAuthor),
            AiryTheme.create(this.unknownAuthor),
        ];
    }
}
