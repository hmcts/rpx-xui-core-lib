import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { CaseStateMultiSelectComponent } from './case-state-multi-select.component';
import { WorkbasketFiltersComponent } from './workbasket-filters.component';
import { DatePickerRangeComponent } from './date-picker-range.component';

@NgModule({
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RpxTranslationModule.forChild()],
  declarations: [CaseStateMultiSelectComponent, WorkbasketFiltersComponent, DatePickerRangeComponent],
  exports: [WorkbasketFiltersComponent, CaseStateMultiSelectComponent]
})
export class WorkbasketFiltersModule {}
