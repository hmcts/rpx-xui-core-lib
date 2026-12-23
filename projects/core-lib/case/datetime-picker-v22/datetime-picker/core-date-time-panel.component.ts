import { Component, EventEmitter, Input, Output, ViewEncapsulation } from '@angular/core';
import type { ThemePalette } from '@angular/material/core';
import { Moment } from 'moment';

/**
 * Core-owned date and time controls used by DatetimePickerComponent.
 */
@Component({
  selector: 'ccd-core-date-time-panel',
  templateUrl: './core-date-time-panel.component.html',
  styleUrls: ['./core-date-time-panel.component.scss'],
  encapsulation: ViewEncapsulation.None,
  standalone: false
})
export class CoreDateTimePanelComponent {
  @Input({ required: true }) public selectedDate: Moment;
  @Input() public minimumDate: Moment | null = null;
  @Input() public maximumDate: Moment | null = null;
  @Input() public startView: 'month' | 'year' | 'multi-year' = 'month';
  @Input() public showTimeControls = true;
  @Input() public showMinutes = true;
  @Input() public showSeconds = false;
  @Input() public useMeridian = false;
  @Input() public showSpinners = true;
  @Input() public touchUi = false;
  @Input() public stepHour = 1;
  @Input() public stepMinute = 1;
  @Input() public stepSecond = 1;
  @Input() public color: ThemePalette = 'primary';

  @Output() public readonly selectedDateChange = new EventEmitter<Moment>();
  @Output() public readonly confirm = new EventEmitter<Moment>();
  @Output() public readonly cancel = new EventEmitter<void>();
  @Output() public readonly yearPicked = new EventEmitter<Moment>();
  @Output() public readonly monthPicked = new EventEmitter<Moment>();

  public get hourValue(): number {
    if (!this.selectedDate) {
      return 0;
    }
    const hour = this.selectedDate.hour();
    return this.useMeridian ? (hour % 12 || 12) : hour;
  }

  public get meridianValue(): 'AM' | 'PM' {
    if (this.selectedDate && this.selectedDate.hour() >= 12) {
      return 'PM';
    }
    return 'AM';
  }

  public dateSelected(value: Moment | null): void {
    if (!value || !this.selectedDate) {
      return;
    }
    this.emitDate(value.clone().set({
      hour: this.selectedDate.hour(),
      minute: this.selectedDate.minute(),
      second: this.selectedDate.second(),
      millisecond: this.selectedDate.millisecond()
    }));
  }

  public hourChanged(value: string): void {
    if (!this.selectedDate) {
      return;
    }
    const entered = Number(value);
    if (!Number.isFinite(entered)) {
      return;
    }
    const hour = Math.max(this.useMeridian ? 1 : 0, Math.min(this.useMeridian ? 12 : 23, Math.trunc(entered)));
    const normalized = this.useMeridian
      ? (hour % 12) + (this.meridianValue === 'PM' ? 12 : 0)
      : hour;
    this.emitDate(this.selectedDate.clone().hour(normalized));
  }

  public minuteChanged(value: string): void {
    this.updateUnit(value, 'minute');
  }

  public secondChanged(value: string): void {
    this.updateUnit(value, 'second');
  }

  public stepTime(unit: 'hour' | 'minute' | 'second', direction: -1 | 1): void {
    if (!this.selectedDate) {
      return;
    }
    const step = { hour: this.stepHour, minute: this.stepMinute, second: this.stepSecond }[unit];
    if (!Number.isInteger(step) || step < 1) {
      return;
    }
    const next = this.selectedDate.clone().add(direction * step, unit);
    if ((this.minimumDate?.isValid() && next.isBefore(this.minimumDate)) ||
        (this.maximumDate?.isValid() && next.isAfter(this.maximumDate))) {
      return;
    }
    this.emitDate(next);
  }

  public meridianChanged(value: string): void {
    if (!this.selectedDate || (value !== 'AM' && value !== 'PM')) {
      return;
    }
    const twelveHour = this.selectedDate.hour() % 12;
    this.emitDate(this.selectedDate.clone().hour(twelveHour + (value === 'PM' ? 12 : 0)));
  }

  public confirmSelection(): void {
    if (this.selectedDate) {
      this.confirm.emit(this.selectedDate.clone());
    }
  }

  private updateUnit(value: string, unit: 'minute' | 'second'): void {
    if (!this.selectedDate) {
      return;
    }
    const entered = Number(value);
    if (!Number.isFinite(entered)) {
      return;
    }
    const bounded = Math.max(0, Math.min(59, Math.trunc(entered)));
    this.emitDate(this.selectedDate.clone().set(unit, bounded));
  }

  private emitDate(value: Moment): void {
    this.selectedDate = value;
    this.selectedDateChange.emit(value.clone());
  }
}
