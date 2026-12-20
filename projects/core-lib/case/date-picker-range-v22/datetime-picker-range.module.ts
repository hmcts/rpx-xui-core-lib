import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { DatetimePickerModule } from '@hmcts/rpx-xui-core-lib/case/datetime-picker-v22';
import { DatetimePickerRangeComponentV22 } from './datetime-picker-range.component';

@NgModule({
  imports: [CommonModule, DatetimePickerModule, RpxTranslationModule.forChild()],
  declarations: [DatetimePickerRangeComponentV22],
  exports: [DatetimePickerRangeComponentV22]
})
export class DatetimePickerRangeModuleV22 {}
