import { Component } from '@angular/core';
import { DatetimePickerRangeRenderer } from '@hmcts/rpx-xui-core-lib/case/date-picker-range-shared';

@Component({
  selector: 'rpx-date-picker-range-v22',
  templateUrl: '../workbasket-filters/date-picker-range-renderer.component.html',
  styleUrls: ['../workbasket-filters/date-picker-range-renderer.component.scss'],
  standalone: false
})
export class DatetimePickerRangeComponentV22 extends DatetimePickerRangeRenderer {}
