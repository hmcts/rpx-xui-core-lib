import { Component, Input, Output } from '@angular/core';
import type { EventEmitter } from '@angular/core';
import type { FormGroup } from '@angular/forms';
import { DatePickerRangeRendererBase } from '@hmcts/rpx-xui-core-lib/case/workbasket-filters';
import type { WorkbasketFilterValidationError } from '@hmcts/rpx-xui-core-lib/case/workbasket-filters';

/** Provides Angular bindings in the paired-picker entry. */
@Component({ template: '', standalone: false })
export abstract class DatetimePickerRangeRenderer extends DatePickerRangeRendererBase {
  @Input() declare formGroup: FormGroup;
  @Input() declare emptyDateValue: '' | null;
  @Input() declare useFieldIdsForInputs: boolean;
  @Output() declare validationErrors: EventEmitter<WorkbasketFilterValidationError[]>;
}
