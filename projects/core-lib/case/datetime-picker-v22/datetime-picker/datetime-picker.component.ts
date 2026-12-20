import { DateAdapter, MAT_DATE_FORMATS, MAT_DATE_LOCALE, MatDateFormats } from '@angular/material/core';
import { MAT_MOMENT_DATE_ADAPTER_OPTIONS, MomentDateAdapter } from '@angular/material-moment-adapter';
import { ConnectedPosition } from '@angular/cdk/overlay';
import { Component, ElementRef, Inject, Input, OnDestroy, OnInit, ViewChild, ViewEncapsulation } from '@angular/core';
import { AbstractControl, FormControl, ValidationErrors, Validators } from '@angular/forms';
import { Moment } from 'moment/moment';
import { Subscription } from 'rxjs';

import moment from 'moment';
import { AbstractFormFieldComponent, CaseField, FormatTranslatorService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CUSTOM_MOMENT_FORMATS } from './datetime-picker-utils';

/**
 * Picker-only Angular 22 entry. Supports calendar selection, field date bounds,
 * format-driven hour/minute/second controls, meridian input and the documented
 * keyboard/overlay behavior. It intentionally does not expose the legacy
 * third-party spinner, touch UI, color or step-size settings.
 */
@Component({
  selector: 'ccd-datetime-picker',
  templateUrl: './datetime-picker.component.html',
  styleUrls: ['./datetime-picker.component.scss'],
  encapsulation: ViewEncapsulation.None,
  providers: [
    {
      provide: MAT_DATE_FORMATS,
      useFactory: (): MatDateFormats => ({
        parse: { ...CUSTOM_MOMENT_FORMATS.parse },
        display: { ...CUSTOM_MOMENT_FORMATS.display }
      })
    },
    {
      provide: DateAdapter,
      useClass: MomentDateAdapter,
      deps: [MAT_DATE_LOCALE, MAT_MOMENT_DATE_ADAPTER_OPTIONS]
    },
    { provide: MAT_MOMENT_DATE_ADAPTER_OPTIONS, useValue: { useUtc: true } }
  ],
  standalone: false
})

export class DatetimePickerComponentV22 extends AbstractFormFieldComponent implements OnInit, OnDestroy {

  /** The v22 entry exposes the picker behavior implemented by its Core-owned panel. */
  public showSeconds = false;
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

  constructor(private readonly formatTranslationService: FormatTranslatorService,
    @Inject(MAT_DATE_FORMATS) private readonly matDateFormats: MatDateFormats) {
    super();
  }

  public ngOnInit(): void {
    this.dateTimeEntryFormat = this.formatTranslationService.showOnlyDates(this.caseField.dateTimeEntryFormat);
    this.configureDatePicker(this.dateTimeEntryFormat);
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
  }

  public focusIn(): void {
    this.setDateTimeFormat();
  }

  public focusOut(): void {
    // focus out needed to obtain errors (relevant to formatting)
    this.dateControl.markAsTouched();
    this.formatValueAndSetErrors();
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
    if (!value?.isValid()) {
      return;
    }
    this.dateControl.setValue(value.format(this.momentFormat));
    this.dateControl.markAsDirty();
    this.dateControl.markAsTouched();
    this.pickerOpen = false;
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
    this.dateControl.setValue(value);
  }

  public pickerKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.cancelPicker();
    }
  }

  public minDate(caseField: CaseField): Date {
    // set minimum date
    if (caseField.field_type.min instanceof Date) {
      this.minimumDate = caseField.field_type.min ? new Date(caseField.field_type.min) : this.minimumDate;
    }
    return this.minimumDate;
  }

  public maxDate(caseField: CaseField): Date {
    // set maximum date
    if (caseField.field_type.max instanceof Date) {
      this.maximumDate = caseField.field_type.max ? new Date(caseField.field_type.max) : this.maximumDate;
    }
    return this.maximumDate;
  }

  public configureDatePicker(dateTimePickerFormat: string): void {
    if (this.caseField.field_type.type === 'Date') {
      this.hideTime = true;
      this.checkTime = false;
      this.dateTimeEntryFormat = this.formatTranslationService.removeTime(this.dateTimeEntryFormat);
      this.momentFormat = 'YYYY-MM-DD';
    }

    if (this.checkTime) {

      if (this.formatTranslationService.hasSeconds(dateTimePickerFormat)) {
        this.showSeconds = true;
        this.hideMinutes = false;
        this.hideTime = false;
        if (!this.formatTranslationService.is24Hour(dateTimePickerFormat)) {
          this.enableMeridian = true;
        }
      }
      if (this.formatTranslationService.hasHours(dateTimePickerFormat)) {
        this.hideTime = false;
        if (!this.formatTranslationService.is24Hour(dateTimePickerFormat)) {
          this.enableMeridian = true;
        }
        return;
      }

      if (this.formatTranslationService.hasMinutes(dateTimePickerFormat)) {
        this.hideMinutes = false;
        this.hideTime = false;
        if (!this.formatTranslationService.is24Hour(dateTimePickerFormat)) {
          this.enableMeridian = true;
        }
        return;
      }
    }

    if (this.formatTranslationService.hasDate(dateTimePickerFormat)) {
      return;
    }

    if (this.formatTranslationService.hasNoDay(dateTimePickerFormat)) {
      this.startView = 'multi-year';
    }

    if (this.formatTranslationService.hasNoDayAndMonth(dateTimePickerFormat)) {
      this.startView = 'multi-year';
      this.yearSelection = true;
    }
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
    return parsed.isValid() ? parsed.format(this.dateTimeEntryFormat) : String(value);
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
    if (this.inputElement.nativeElement.value) {
      let formValue = this.inputElement.nativeElement.value;
      formValue = moment(formValue, this.dateTimeEntryFormat).format(this.momentFormat);
      if (formValue !== 'Invalid date') {
        // if not invalid set the value as the formatted value
        this.dateControl.setValue(formValue);
      } else {
        // ensure that the datepicker picks up the invalid error
        const keepErrorText = this.inputElement.nativeElement.value;
        this.dateControl.setValue(keepErrorText);
        this.inputElement.nativeElement.value = keepErrorText;
      }
    } else {
      // ensure required errors are picked up if relevant
      this.dateControl.setValue('');
    }
  }
}
