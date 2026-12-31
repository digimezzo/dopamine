import { TestBed } from '@angular/core/testing';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { Pipe, PipeTransform } from '@angular/core';
import { RadioFilterComponent } from './radio-filter.component';

@Pipe({ name: 'translate', standalone: false })
class TranslateStubPipe implements PipeTransform {
    public transform(x: string): string {
        return x;
    }
}

it('should pick an option of a filtered list on the first click', async () => {
    await TestBed.configureTestingModule({
        declarations: [RadioFilterComponent, TranslateStubPipe],
        imports: [MatAutocompleteModule, MatFormFieldModule, MatInputModule, NoopAnimationsModule],
    }).compileComponents();
    const f = TestBed.createComponent(RadioFilterComponent);
    f.componentInstance.options = ['pop', 'rock', 'jazz'].map((x) => ({ value: x, name: x }));
    const picked: string[] = [];
    f.componentInstance.valueChange.subscribe((x) => picked.push(x));
    f.detectChanges();
    const input: HTMLInputElement = f.nativeElement.querySelector('input');
    input.dispatchEvent(new FocusEvent('focusin'));
    input.focus();
    f.detectChanges();
    input.value = 'ja';
    input.dispatchEvent(new Event('input'));
    f.detectChanges();
    await f.whenStable();
    const option = Array.from(document.querySelectorAll('mat-option')).find((x) => x.textContent?.trim() === 'jazz') as HTMLElement;
    input.blur(); // what pressing the mouse button does
    f.detectChanges();
    // The list must not change under the mouse, or the click lands on another option
    const shown = Array.from(document.querySelectorAll('mat-option')).map((x) => x.textContent?.trim());
    expect(shown).toEqual(['jazz']);
    option.click();
    f.detectChanges();
    expect(picked).toEqual(['jazz']);
    expect(input.value).toEqual('jazz');
});

it('should keep the typed text when nothing matches it', async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
        declarations: [RadioFilterComponent, TranslateStubPipe],
        imports: [MatAutocompleteModule, MatFormFieldModule, MatInputModule, NoopAnimationsModule],
    }).compileComponents();
    const f = TestBed.createComponent(RadioFilterComponent);
    f.componentInstance.options = [{ value: 'jazz', name: 'jazz' }];
    f.detectChanges();
    const input: HTMLInputElement = f.nativeElement.querySelector('input');
    input.dispatchEvent(new FocusEvent('focusin'));
    input.focus();
    f.detectChanges();

    for (const text of ['j', 'jx', 'jxy']) {
        input.value = text;
        input.dispatchEvent(new Event('input'));
        f.detectChanges();
        await f.whenStable();
        await new Promise((resolve) => setTimeout(resolve, 0));
        f.detectChanges();
        expect(input.value).toEqual(text);
    }
});
