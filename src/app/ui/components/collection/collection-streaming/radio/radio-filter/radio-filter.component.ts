import { Component, EventEmitter, Input, Output } from '@angular/core';

export interface RadioFilterOption {
    value: string;
    name: string;
}

/**
 * A dropdown which narrows its options down while typing.
 */
@Component({
    selector: 'app-radio-filter',
    host: { style: 'display: block' },
    templateUrl: './radio-filter.component.html',
    styleUrls: ['./radio-filter.component.scss'],
    standalone: false,
})
export class RadioFilterComponent {
    @Input() public label: string = '';
    @Input() public options: RadioFilterOption[] = [];
    // An empty value means any
    @Input() public value: string = '';
    @Output() public valueChange: EventEmitter<string> = new EventEmitter<string>();

    // What is typed since the list was opened
    public text: string | undefined;

    public get selectedName(): string {
        return this.options.find((x) => x.value === this.value)?.name ?? this.value;
    }

    // Options which contain the text, ignoring case and accents
    public get matches(): RadioFilterOption[] {
        const text: string = this.normalize(this.text ?? '');

        return this.options.filter((x) => this.normalize(x.name).includes(text));
    }

    public select(value: string): void {
        this.text = undefined;

        if (value !== this.value) {
            this.value = value;
            this.valueChange.emit(value);
        }
    }

    private normalize(text: string): string {
        return text
            .normalize('NFD')
            .replace(/\p{Diacritic}/gu, '')
            .toLowerCase()
            .trim();
    }
}
