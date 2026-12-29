import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { WorkbasketFiltersModule } from '@hmcts/rpx-xui-core-lib/case/workbasket-filters';
import { DatetimePickerRangeModuleV22 } from '@hmcts/rpx-xui-core-lib/case/date-picker-range-v22';
import { WorkbasketFiltersV22Component } from './workbasket-filters-v22.component';

@NgModule({
  imports: [CommonModule, WorkbasketFiltersModule, DatetimePickerRangeModuleV22],
  declarations: [WorkbasketFiltersV22Component],
  exports: [WorkbasketFiltersV22Component]
})
export class WorkbasketFiltersV22Module {}
