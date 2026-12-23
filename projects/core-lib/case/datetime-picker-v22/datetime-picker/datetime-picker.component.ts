import { MAT_DATE_FORMATS, MatDateFormats, ThemePalette } from '@angular/material/core';
import { ConnectedPosition } from '@angular/cdk/overlay';
import { ChangeDetectorRef, Component, ElementRef, EventEmitter, Inject, inject, Input, OnDestroy, OnInit, Output, ViewChild, ViewEncapsulation } from '@angular/core';
import { AbstractControl, FormControl, ValidationErrors, Validators } from '@angular/forms';
import { Subscription } from 'rxjs';

import moment, { type Moment } from 'moment';
import { CaseField, FormatTranslatorService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { DatetimePickerField } from '@hmcts/rpx-xui-core-lib/case/datetime-picker-shared';
import { DATE_TIME_PICKER_PROVIDERS, dateBound, updateDateTimeFormatState } from './datetime-picker-utils';

/**
 * Picker-only Angular 22 entry. Supports calendar selection, field date bounds,
 * format-driven hour/minute/second controls, meridian input and the documented
 * keyboard/overlay behavior and the palette's public time controls.
 */
@Component({
  selector: 'ccd-datetime-picker',
  templateUrl: './datetime-picker.component.html',
  styleUrls: ['./datetime-picker.component.scss'],
  encapsulation: ViewEncapsulation.None,
  providers: DATE_TIME_PICKER_PROVIDERS,
  standalone: false
})

export class DatetimePickerComponentV22 extends DatetimePickerField implements OnInit, OnDestroy {

  /** The v22 entry exposes the picker behavior implemented by its Core-owned panel. */
  public showSeconds = false;
  @Input() public showSpinners = true;
  @Input() public touchUi = false;
  @Input() public stepHour = 1;
  @Input() public stepMinute = 1;
  @Input() public stepSecond = 1;
  @Input() public color: ThemePalette = 'primary';
  public enableMeridian = false;
  public hideTime = true;
  public hideMinutes = true;
  public startView: 'month' | 'year' | 'multi-year' = 'month';
  public yearSelection = false;
  public checkTime = true;
  public stringEdited = false;
  public minError = false;
  public maxError = false;
  public dateTimeEntryFormat: string;
  @Input() public caseFieldLabel = true;
  @Output() public readonly dateChange = new EventEmitter<string>();
  public inputValue = '';
  public pickerOpen = false;
  public pickerSelection: Moment;
  public readonly pickerPositions: ConnectedPosition[] = [
    { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top' },
    { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom' }
  ];

  @ViewChild('input', { static: false }) public inputElement: ElementRef<HTMLInputElement>;

  @Input() public dateControl: FormControl = new FormControl(new Date());

  private readonly changeDetector = inject(ChangeDetectorRef);
  private minimumDate = new Date('1800-01-01T00:00:00.000Z');
  private maximumDate: Date = null;
  private momentFormat = 'YYYY-MM-DDTHH:mm:ss.SSS';
  private formattingTimeout: ReturnType<typeof setTimeout>;
  private statusChangesSubscription: Subscription;
  private valueChangesSubscription: Subscription;
  private pendingTypedDateChange?: string;
  private invalidTypedValue?: string;
  private readonly validateDateControl = (control: AbstractControl): ValidationErrors | null =>
    this.validateDateValue(control.value);

  public get calendarButtonLabel(): string {
    return this.hideTime ? 'Choose date' : 'Choose date and time';
  }

  public get disableMinute(): boolean {
    return this.hideMinutes;
  }

  public set disableMinute(disabled: boolean) {
    this.hideMinutes = disabled;
  }

  constructor(private readonly formatTranslationService: FormatTranslatorService,
    @Inject(MAT_DATE_FORMATS) private readonly matDateFormats: MatDateFormats) {
    super();
  }

  public ngOnInit(): void {
    this.dateTimeEntryFormat = this.formatTranslationService.showOnlyDates(this.caseField.dateTimeEntryFormat);
    this.configureDatePicker(this.dateTimeEntryFormat);
    this.setDateTimeFormat();
    // set date control based on mandatory field
    this.dateControl = (this.caseField.isMandatory ?
      this.registerControl(new FormControl(this.caseField.value || '', [Validators.required]))
      : this.registerControl(new FormControl(this.caseField.value))) as FormControl;
    this.dateControl.addValidators(this.validateDateControl);
    this.dateControl.updateValueAndValidity({ emitEvent: false });
    this.inputValue = this.formatStoredValue(this.dateControl.value);
    // in resetting the format just after the page initialises, the input can be reformatted
    // otherwise the last format given will be how the text shown will be displayed
    this.formattingTimeout = setTimeout(() => {
      this.setDateTimeFormat();
      if (!this.dateControl.disabled) this.formatValueAndSetErrors();
    }, 1000);
    const refreshStatus = () => {
      this.minError = this.dateControl.hasError('matDatetimePickerMin');
      this.maxError = this.dateControl.hasError('matDatetimePickerMax');
      if (this.dateControl.disabled) this.cancelPicker();
      this.changeDetector.markForCheck();
    };
    refreshStatus();
    this.statusChangesSubscription = this.dateControl.statusChanges.subscribe(refreshStatus);
    this.valueChangesSubscription = this.dateControl.valueChanges.subscribe(value => {
      if (value !== this.invalidTypedValue) this.invalidTypedValue = undefined;
      this.inputValue = this.invalidTypedValue ?? this.formatStoredValue(value);
      this.changeDetector.markForCheck();
    });
  }

  public ngOnDestroy(): void {
    clearTimeout(this.formattingTimeout);
    this.statusChangesSubscription?.unsubscribe();
    this.valueChangesSubscription?.unsubscribe();
    this.dateControl.removeValidators(this.validateDateControl);
    this.dateControl.updateValueAndValidity({ emitEvent: false });
  }

  public setDateTimeFormat(): void {
    this.matDateFormats.parse.dateInput = this.dateTimeEntryFormat;
    this.matDateFormats.display.dateInput = this.dateTimeEntryFormat;
  }

  /*
  When the value changes, update the form control
  */
  public valueChanged(): void {
    if (this.dateControl.disabled) return;
    this.formatValueAndSetErrors();
    if (this.pendingTypedDateChange !== this.dateControl.value) {
      this.dateChange.emit(this.dateControl.value ?? '');
    }
    this.pendingTypedDateChange = undefined;
  }

  public focusIn(): void {
    this.setDateTimeFormat();
  }

  public focusOut(): void {
    // focus out needed to obtain errors (relevant to formatting)
    if (this.dateControl.disabled) return;
    this.dateControl.markAsTouched();
    this.valueChanged();
  }

  public toggleClick(): void {
    this.setDateTimeFormat();
  }

  public openPicker(): void {
    if (this.dateControl.disabled) {
      return;
    }
    this.toggleClick();
    const value = this.parseStoredDate(this.dateControl.value);
    this.pickerSelection = value.isValid() ? value : moment.utc();
    this.pickerOpen = true;
    this.changeDetector.markForCheck();
  }

  public cancelPicker(): void {
    this.pickerOpen = false;
    this.changeDetector.markForCheck();
  }

  public applyPickerSelection(value: Moment): void {
    if (this.dateControl.disabled || !value?.isValid() || this.validateDateBounds(value)) {
      return;
    }
    this.invalidTypedValue = undefined;
    this.dateControl.setValue(value.format(this.momentFormat));
    this.dateControl.markAsDirty();
    this.dateControl.markAsTouched();
    this.pickerOpen = false;
    this.pendingTypedDateChange = undefined;
    this.dateChange.emit(this.dateControl.value);
  }

  public pickerSelectionChanged(value: Moment): void {
    this.pickerSelection = value.clone();
  }

  public pickerMinimumDate(): Moment {
    return moment.utc(this.minDate(this.caseField));
  }

  public pickerMaximumDate(): Moment | null {
    const value = this.maxDate(this.caseField);
    if (!value) return null;
    const bound = moment.utc(value);
    // Midnight date-only limits include the whole calendar day. Explicit times stay exact.
    return bound.isSame(bound.clone().startOf('day')) ? bound.endOf('day') : bound;
  }

  public inputChanged(value: string): void {
    if (this.dateControl.disabled) return;
    this.inputValue = value;
    this.dateControl.markAsDirty();
    const wasInvalid = this.invalidTypedValue !== undefined;
    const formattedValue = this.parseTypedInput(value);
    if (!value || this.invalidTypedValue !== undefined) {
      this.pendingTypedDateChange = undefined;
      this.dateControl.setValue(formattedValue);
      return;
    }
    if (this.dateControl.value !== formattedValue || wasInvalid) {
      this.dateControl.setValue(formattedValue);
      this.pendingTypedDateChange = formattedValue;
      this.dateChange.emit(formattedValue);
    }
  }

  public pickerKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.cancelPicker();
    }
  }

  public minDate(caseField: CaseField): Date {
    this.minimumDate = dateBound(caseField.field_type.min, this.minimumDate);
    return this.minimumDate;
  }

  public maxDate(caseField: CaseField): Date {
    this.maximumDate = dateBound(caseField.field_type.max, this.maximumDate);
    return this.maximumDate;
  }

  public configureDatePicker(dateTimePickerFormat: string): void {
    this.momentFormat = updateDateTimeFormatState(
      this.caseField.field_type.type,
      dateTimePickerFormat,
      this.formatTranslationService,
      this
    ) ?? this.momentFormat;
  }

  public yearSelected(event: Moment): void {
    if (this.startView === 'multi-year' && this.yearSelection) {
      this.applyPickerSelection(event);
    }
  }

  public monthSelected(event: Moment): void {
    if (this.startView === 'multi-year') {
      this.applyPickerSelection(event);
    }
  }

  private formatStoredValue(value: unknown): string {
    if (value === null || value === undefined || value === '') {
      return '';
    }
    const parsed = this.parseStoredDate(value);
    if (parsed.isValid()) {
      return parsed.format(this.dateTimeEntryFormat);
    }
    if (typeof value === 'string') {
      return value;
    }
    return value instanceof Date && !Number.isNaN(value.valueOf()) ? value.toISOString() : '';
  }

  private parseStoredDate(value: unknown): Moment {
    if (typeof value !== 'string' && typeof value !== 'number' && !moment.isDate(value) && !moment.isMoment(value)) {
      return moment.invalid();
    }
    return moment.utc(value, [this.momentFormat, this.dateTimeEntryFormat, moment.ISO_8601], true);
  }

  private validateDateValue(value: unknown): ValidationErrors | null {
    if (value === null || value === undefined || value === '') {
      return null;
    }
    const selected = this.parseStoredDate(value);
    if (value === this.invalidTypedValue || !selected.isValid()) {
      const text = typeof value === 'string' || typeof value === 'number' ? String(value) : '';
      return { matDatetimePickerParse: { text } };
    }
    return this.validateDateBounds(selected);
  }

  private validateDateBounds(selected: Moment): ValidationErrors | null {
    const minimum = this.pickerMinimumDate();
    const maximum = this.pickerMaximumDate();
    if (minimum.isValid() && selected.isBefore(minimum)) {
      return { matDatetimePickerMin: { min: minimum.toISOString(), actual: selected.toISOString() } };
    }
    if (maximum?.isValid() && selected.isAfter(maximum)) {
      return { matDatetimePickerMax: { max: maximum.toISOString(), actual: selected.toISOString() } };
    }
    return null;
  }

  private formatValueAndSetErrors(): void {
    const previousInvalidValue = this.invalidTypedValue;
    const value = this.parseTypedInput(this.inputElement.nativeElement.value);
    if (this.dateControl.value !== value || previousInvalidValue !== this.invalidTypedValue) {
      this.dateControl.setValue(value);
    }
  }

  private parseTypedInput(value: string): string | null {
    const parsed = moment(value, this.dateTimeEntryFormat, true);
    this.invalidTypedValue = value && !parsed.isValid() ? value : undefined;
    const emptyInput = this.emptyValue === null ? null : '';
    return parsed.isValid() ? parsed.format(this.momentFormat) : value || emptyInput;
  }
}
