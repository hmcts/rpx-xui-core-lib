import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { WorkbasketFiltersComponent } from './workbasket-filters.component';

@NgModule({
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RpxTranslationModule.forChild()],
  declarations: [WorkbasketFiltersComponent],
  exports: [WorkbasketFiltersComponent]
})
export class WorkbasketFiltersModule {}
