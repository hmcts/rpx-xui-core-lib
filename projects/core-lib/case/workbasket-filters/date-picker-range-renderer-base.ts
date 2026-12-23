import { Component } from '@angular/core';
import { CaseField, FieldsUtils } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { DatePickerRangeComponent } from './date-picker-range.component';

/** Shared field contract for the Angular 20 and Angular 22 paired-picker wrappers. */
@Component({ template: '', standalone: false })
export abstract class DatePickerRangeRendererBase extends DatePickerRangeComponent {
  public readonly dateFromField: CaseField = DatePickerRangeRendererBase.createField('dateFrom', 'Date From');
  public readonly dateToField: CaseField = DatePickerRangeRendererBase.createField('dateTo', 'Date To');

  private static createField(id: string, label: string): CaseField {
    return FieldsUtils.convertToCaseField({
      id,
      label,
      display_context: 'OPTIONAL',
      display_context_parameter: '#DATETIMEENTRY(DD/MM/YY)',
      field_type: { id: 'DateTime', type: 'DateTime' }
    });
  }
}
