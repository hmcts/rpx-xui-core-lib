import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { DatetimePickerModule } from '../datetime-picker/datetime-picker.module';
import { DatetimePickerRangeComponentV20 } from './datetime-picker-range.component';

@NgModule({
  imports: [CommonModule, DatetimePickerModule, RpxTranslationModule.forChild()],
  declarations: [DatetimePickerRangeComponentV20],
  exports: [DatetimePickerRangeComponentV20]
})
export class DatetimePickerRangeModuleV20 {}
