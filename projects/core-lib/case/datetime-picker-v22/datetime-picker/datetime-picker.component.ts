import { MAT_DATE_FORMATS, MatDateFormats } from '@angular/material/core';
import { ConnectedPosition } from '@angular/cdk/overlay';
import { Component, ElementRef, EventEmitter, Inject, Input, OnDestroy, OnInit, Output, ViewChild, ViewEncapsulation } from '@angular/core';
import { AbstractControl, FormControl, ValidationErrors, Validators } from '@angular/forms';
import { Moment } from 'moment/moment';
import { Subscription } from 'rxjs';

import moment from 'moment';
import { AbstractFormFieldComponent, CaseField, FormatTranslatorService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { DATE_TIME_PICKER_PROVIDERS, dateBound, setDateControlFromInput, updateDateTimeFormatState } from './datetime-picker-utils';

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

export class DatetimePickerComponentV22 extends AbstractFormFieldComponent implements OnInit, OnDestroy {

  /** The v22 entry exposes the picker behavior implemented by its Core-owned panel. */
  public showSeconds = false;
  @Input() public showSpinners = true;
  @Input() public touchUi = false;
  @Input() public stepHour = 1;
  @Input() public stepMinute = 1;
  @Input() public stepSecond = 1;
  @Input() public color: 'primary' | 'accent' | 'warn' = 'primary';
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
  @Input() public errorDescriptionId: string | null = null;
  @Input() public emptyValue: '' | null = '';
  @Input() public useFieldIdForInput = false;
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

  private minimumDate = new Date('01/01/1800');
  private maximumDate: Date = null;
  private momentFormat = 'YYYY-MM-DDTHH:mm:ss.SSS';
  private formattingTimeout: ReturnType<typeof setTimeout>;
  private statusChangesSubscription: Subscription;
  private valueChangesSubscription: Subscription;
  private pendingTypedDateChange?: string;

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
    this.dateControl.addValidators((control: AbstractControl): ValidationErrors | null => this.validateDateBounds(control.value));
    this.dateControl.updateValueAndValidity({ emitEvent: false });
    this.inputValue = this.formatStoredValue(this.dateControl.value);
    // in resetting the format just after the page initialises, the input can be reformatted
    // otherwise the last format given will be how the text shown will be displayed
    this.formattingTimeout = setTimeout(() => {
      this.setDateTimeFormat();
      this.formatValueAndSetErrors();
    }, 1000);
    // when the status changes check that the maximum/minimum date has not been exceeded
    this.statusChangesSubscription = this.dateControl.statusChanges.subscribe(() => {
      this.minError = this.dateControl.hasError('matDatetimePickerMin');
      this.maxError = this.dateControl.hasError('matDatetimePickerMax');
    });
    this.valueChangesSubscription = this.dateControl.valueChanges.subscribe(value => {
      this.inputValue = this.formatStoredValue(value);
    });
  }

  public ngOnDestroy(): void {
    clearTimeout(this.formattingTimeout);
    this.statusChangesSubscription?.unsubscribe();
    this.valueChangesSubscription?.unsubscribe();
  }

  public setDateTimeFormat(): void {
    this.matDateFormats.parse.dateInput = this.dateTimeEntryFormat;
    this.matDateFormats.display.dateInput = this.dateTimeEntryFormat;
  }

  /*
  When the value changes, update the form control
  */
  public valueChanged(): void {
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
    const value = moment(this.dateControl.value, [this.momentFormat, this.dateTimeEntryFormat, moment.ISO_8601], true);
    this.pickerSelection = value.isValid() ? value : moment();
    this.pickerOpen = true;
  }

  public cancelPicker(): void {
    this.pickerOpen = false;
  }

  public applyPickerSelection(value: Moment): void {
    if (!value?.isValid() || this.validateDateBounds(value.format(this.momentFormat))) {
      return;
    }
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
    return moment(this.minDate(this.caseField));
  }

  public pickerMaximumDate(): Moment | null {
    const value = this.maxDate(this.caseField);
    return value ? moment(value) : null;
  }

  public inputChanged(value: string): void {
    this.inputValue = value;
    this.dateControl.markAsDirty();
    const formattedValue = moment(value, this.dateTimeEntryFormat, true).format(this.momentFormat);
    if (formattedValue === 'Invalid date') {
      this.pendingTypedDateChange = undefined;
      this.dateControl.setValue(value);
      return;
    }
    if (this.dateControl.value !== formattedValue) {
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
    const parsed = moment(value, [this.momentFormat, moment.ISO_8601], true);
    if (parsed.isValid()) {
      return parsed.format(this.dateTimeEntryFormat);
    }
    if (typeof value === 'string') {
      return value;
    }
    return value instanceof Date && !Number.isNaN(value.valueOf()) ? value.toISOString() : '';
  }

  private validateDateBounds(value: unknown): ValidationErrors | null {
    if (value === null || value === undefined || value === '') {
      return null;
    }
    const selected = moment(value, [this.momentFormat, this.dateTimeEntryFormat, moment.ISO_8601], true);
    if (!selected.isValid()) {
      return null;
    }
    const minimum = this.caseField.field_type.min instanceof Date ? moment(this.caseField.field_type.min) : null;
    const maximum = this.caseField.field_type.max instanceof Date ? moment(this.caseField.field_type.max) : null;
    if (minimum?.isValid() && selected.isBefore(minimum)) {
      return { matDatetimePickerMin: { min: minimum.toISOString(), actual: selected.toISOString() } };
    }
    if (maximum?.isValid() && selected.isAfter(maximum)) {
      return { matDatetimePickerMax: { max: maximum.toISOString(), actual: selected.toISOString() } };
    }
    return null;
  }

  private formatValueAndSetErrors(): void {
    setDateControlFromInput(
      this.inputElement.nativeElement,
      value => this.dateControl.setValue(value === '' && this.emptyValue === null ? null : value),
      this.dateTimeEntryFormat,
      this.momentFormat
    );
  }
}
