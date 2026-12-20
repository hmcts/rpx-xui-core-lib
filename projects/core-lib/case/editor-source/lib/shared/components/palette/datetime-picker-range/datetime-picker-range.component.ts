import { Component } from '@angular/core';
import { CaseField, FieldsUtils } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { DatePickerRangeComponent } from '@hmcts/rpx-xui-core-lib/case/workbasket-filters';

@Component({
  selector: 'rpx-date-picker-range-v20',
  templateUrl: './datetime-picker-range.component.html',
  styleUrls: ['./datetime-picker-range.component.scss'],
  standalone: false
})
export class DatetimePickerRangeComponentV20 extends DatePickerRangeComponent {
  public readonly dateFromField: CaseField = DatetimePickerRangeComponentV20.createField('dateFrom', 'Date From');
  public readonly dateToField: CaseField = DatetimePickerRangeComponentV20.createField('dateTo', 'Date To');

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
