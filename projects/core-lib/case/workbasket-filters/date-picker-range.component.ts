import { Component, EventEmitter, Input, Output } from '@angular/core';
import { AbstractControl, FormGroup } from '@angular/forms';
import type { WorkbasketFilterValidationError } from './workbasket-filter.contracts';

type DateRangeControlName = 'dateFrom' | 'dateTo';

@Component({
  selector: 'rpx-date-picker-range',
  templateUrl: './date-picker-range.component.html',
  styleUrls: ['./date-picker-range.component.scss'],
  standalone: false
})
export class DatePickerRangeComponent {
  public static readonly DATE_FROM: DateRangeControlName = 'dateFrom';
  public static readonly DATE_TO: DateRangeControlName = 'dateTo';
  public static readonly DATE_RANGE_ERROR = 'dateRange';
  public static readonly DATE_RANGE_ERROR_MESSAGE = 'Date To must be the same as or later than Date From';

  @Input() public formGroup: FormGroup = new FormGroup({});
  @Input() public emptyDateValue: '' | null = '';
  @Input() public useFieldIdsForInputs = false;
  @Output() public validationErrors = new EventEmitter<WorkbasketFilterValidationError[]>();

  public dateRangeErrors: WorkbasketFilterValidationError[] = [];

  public static isRangeControl(controlName: string): boolean {
    return controlName === DatePickerRangeComponent.DATE_FROM || controlName === DatePickerRangeComponent.DATE_TO;
  }

  public dateInputValue(controlName: DateRangeControlName): string {
    const value = this.formGroup.get(controlName)?.value;
    if (typeof value !== 'string') return '';
    return DatePickerRangeComponent.parseDate(value) ? value.slice(0, 10) : '';
  }

  public errorMessage(controlName: DateRangeControlName): string {
    return this.dateRangeErrors.find(error => error.id === controlName)?.message ?? '';
  }

  public setDateValue(controlName: DateRangeControlName, value: string): void {
    const control = this.formGroup.get(controlName);
    if (!control) return;
    control.setValue(value || null);
    control.markAsDirty();
    this.validateDateRange();
  }

  public normaliseDateRange(): void {
    this.setRangeBoundary(DatePickerRangeComponent.DATE_FROM, 'start');
    this.setRangeBoundary(DatePickerRangeComponent.DATE_TO, 'end');
  }

  public reset(): void {
    this.formGroup.get(DatePickerRangeComponent.DATE_FROM)?.reset();
    this.formGroup.get(DatePickerRangeComponent.DATE_TO)?.reset();
    this.validateDateRange();
  }

  public validateDateRange(): WorkbasketFilterValidationError[] {
    const dateFrom = this.formGroup.get(DatePickerRangeComponent.DATE_FROM);
    const dateTo = this.formGroup.get(DatePickerRangeComponent.DATE_TO);
    const parsedFrom = dateFrom ? DatePickerRangeComponent.parseDate(dateFrom.value) : null;
    const parsedTo = dateTo ? DatePickerRangeComponent.parseDate(dateTo.value) : null;
    const errors = [
      this.getControlError(DatePickerRangeComponent.DATE_FROM, dateFrom, parsedFrom),
      this.getControlError(DatePickerRangeComponent.DATE_TO, dateTo, parsedTo)
    ].filter((error): error is WorkbasketFilterValidationError => error !== null);

    const invalidRange = Boolean(
      dateFrom?.valid && dateTo?.valid && parsedFrom && parsedTo && parsedTo.getTime() < parsedFrom.getTime()
    );
    this.setFormGroupRangeError(invalidRange);
    if (invalidRange) {
      errors.push({
        id: DatePickerRangeComponent.DATE_TO,
        message: DatePickerRangeComponent.DATE_RANGE_ERROR_MESSAGE
      });
    }

    this.dateRangeErrors = errors;
    this.validationErrors.emit(errors);
    return errors;
  }

  private setRangeBoundary(controlName: DateRangeControlName, boundary: 'start' | 'end'): void {
    const control = this.formGroup.get(controlName);
    const parsed = control ? DatePickerRangeComponent.parseDate(control.value) : null;
    if (!control || !parsed) return;

    const hasExplicitOffset = typeof control.value === 'string'
      && /T.*(?:Z|[+-]\d{2}:?\d{2})$/.test(control.value);
    const offsetDate = hasExplicitOffset && typeof control.value === 'string'
      ? new Date(control.value.replace(/([+-]\d{2})(\d{2})$/, '$1:$2'))
      : null;
    const localYear = offsetDate?.getFullYear();
    if (offsetDate && (!Number.isFinite(offsetDate.getTime()) || localYear === undefined || localYear < 0 || localYear > 9999)) return;

    const date = offsetDate
      ? `${String(offsetDate.getFullYear()).padStart(4, '0')}-${String(offsetDate.getMonth() + 1).padStart(2, '0')}-${String(offsetDate.getDate()).padStart(2, '0')}`
      : parsed.toISOString().slice(0, 10);
    const value = boundary === 'start' ? `${date}T00:00:00.000` : `${date}T23:59:59.999`;
    control.setValue(value);
  }

  private getControlError(
    id: DateRangeControlName,
    control: AbstractControl | null,
    parsed: Date | null
  ): WorkbasketFilterValidationError | null {
    if (!control) return null;
    const label = id === DatePickerRangeComponent.DATE_FROM ? 'Date From' : 'Date To';
    if (control.hasError('matDatetimePickerMin') || control.hasError('min')) {
      return { id, message: `${label} is older than the minimum date allowed` };
    }
    if (control.hasError('matDatetimePickerMax') || control.hasError('max')) {
      return { id, message: `${label} is later than the maximum date allowed` };
    }
    if (control.hasError('matDatetimePickerParse') || control.hasError('pattern') || (control.value && !parsed)) {
      return { id, message: `${label} is not valid. Please provide a valid date` };
    }
    return null;
  }

  private setFormGroupRangeError(invalidRange: boolean): void {
    const errors = { ...(this.formGroup.errors ?? {}) };
    if (invalidRange) {
      errors[DatePickerRangeComponent.DATE_RANGE_ERROR] = DatePickerRangeComponent.DATE_RANGE_ERROR_MESSAGE;
    } else {
      delete errors[DatePickerRangeComponent.DATE_RANGE_ERROR];
    }
    this.formGroup.setErrors(Object.keys(errors).length ? errors : null);
  }

  private static parseDate(value: unknown): Date | null {
    if (typeof value !== 'string') return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,9})?)?(?:Z|[+-](?:0\d|1\d|2[0-3]):?[0-5]\d)?)?$/
      .exec(value);
    if (!match) return null;
    const [, yearText, monthText, dayText] = match;
    const year = Number(yearText);
    const month = Number(monthText);
    const day = Number(dayText);
    const parsed = new Date(0);
    parsed.setUTCHours(0, 0, 0, 0);
    parsed.setUTCFullYear(year, month - 1, day);
    return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day
      ? parsed
      : null;
  }
}
