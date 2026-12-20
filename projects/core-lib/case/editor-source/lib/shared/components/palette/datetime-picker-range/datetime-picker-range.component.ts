import { Component } from '@angular/core';
import { DatePickerRangeRendererBase } from '@hmcts/rpx-xui-core-lib/case/workbasket-filters';

@Component({
  selector: 'rpx-date-picker-range-v20',
  templateUrl: '../../../../../../workbasket-filters/date-picker-range-renderer.component.html',
  styleUrls: ['../../../../../../workbasket-filters/date-picker-range-renderer.component.scss'],
  standalone: false
})
export class DatetimePickerRangeComponentV20 extends DatePickerRangeRendererBase {}
