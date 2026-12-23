import { ChangeDetectorRef, Component, forwardRef, Input, Optional } from '@angular/core';
import { ControlValueAccessor, FormControl, NG_VALIDATORS, NG_VALUE_ACCESSOR, ValidationErrors, Validator } from '@angular/forms';

@Component({
    selector: 'ccd-money-gbp-input',
    template: `<input class="form-control form-control-1-8"
                    type="text"
                    [id]="id"
                    [name]="name"
                    [value]="displayValue"
                    (change)="onChange($event)"
                    (keyup)="onChange($event)"
                    (blur)="onTouched()"
                    [disabled]="disabled"/>`,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => MoneyGbpInputComponent),
      multi: true
    },
    {
      provide: NG_VALIDATORS,
      useExisting: forwardRef(() => MoneyGbpInputComponent),
      multi: true
    }
  ],
  standalone: false
})
export class MoneyGbpInputComponent implements ControlValueAccessor, Validator {

  public constructor(@Optional() private readonly changeDetectorRef: ChangeDetectorRef = null) { }

  private static readonly PATTERN_REGEXP = new RegExp('^-?\\d*(\\.\\d{0,2})?$');

  @Input()
  public id: string;

  @Input()
  public name: string;

  @Input()
  public mandatory: boolean;

  @Input()
  public formControl: FormControl;

  public displayValue: string = null;
  public disabled: boolean;

  private rawValue: string;

  // change events from the textarea
  public onChange(event: Event) {

    // get value from input
    const newValue = (event.target as HTMLInputElement).value;

    if (newValue && MoneyGbpInputComponent.PATTERN_REGEXP.test(newValue)) {
      const parts = newValue.split('.');

      if (!parts[1]) {
        parts[1] = '00';
      } else {
        while (2 > parts[1].length) {
          parts[1] += '0';
        }
      }

      this.rawValue = parts.join('');
    } else {
      // When pattern not matched, value is passed as is so that it fails validation.
      this.rawValue = newValue;
    }

    // update the form
    this.propagateChange(this.rawValue);
  }

  // Preserve the Toolkit ControlValueAccessor signature.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public writeValue(obj: any): void {
    if (obj === null || obj === undefined || obj === '') {
      this.rawValue = obj;
      this.displayValue = null;
      this.changeDetectorRef?.markForCheck();
      return;
    }
    if (!obj) return;
    this.rawValue = obj;
    // Decimal models retain their existing display contract.
    if (obj.includes('.')) {
      this.displayValue = obj;
      this.changeDetectorRef?.markForCheck();
      return;
    }
    const negative = obj.startsWith('-');
    const digits = negative ? obj.slice(1) : obj;
    const integerPart = digits.slice(0, -2) || '0';
    const decimalPart = digits.slice(-2).padStart(2, '0');
    this.displayValue = [negative ? '-' + integerPart : integerPart, decimalPart].join('.');
    this.changeDetectorRef?.markForCheck();
  }

  // Preserve the Toolkit ControlValueAccessor signature.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public registerOnChange(fn: any): void {
    this.propagateChange = fn;
  }

  // Preserve the Toolkit ControlValueAccessor signature.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public registerOnTouched(fn: any): void {
    this.onTouched = fn;
  }

  public onTouched: () => void = () => { };

  public setDisabledState(isDisabled: boolean): void {
    this.disabled = isDisabled;
    this.changeDetectorRef?.markForCheck();
  }

  public validate(control: FormControl): ValidationErrors {
    if (this.mandatory && !control.value) {
      return {
        pattern: 'This field is required'
      };
    }
    if (control.value && !MoneyGbpInputComponent.PATTERN_REGEXP.test(control.value)) {
      return {
        pattern: 'Should only contain numbers with up to 2 decimal places'
      };
    }
    return undefined;
  }

  // Preserve the Toolkit ControlValueAccessor signature.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  public registerOnValidatorChange(_: () => void): void {
    // Not used.
  }

  private propagateChange: (value: unknown) => void = () => { };

}
