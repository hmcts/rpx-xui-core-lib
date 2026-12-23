import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import {
  WORKBASKET_ALERTS,
  WORKBASKET_FILTER_STORAGE,
  WORKBASKET_INPUT_SOURCE,
  WORKBASKET_JURISDICTION,
  WorkbasketFiltersModule as CoreWorkbasketFiltersModule
} from '@hmcts/rpx-xui-core-lib/case/workbasket-filters';
import { AlertService } from '../../services/alert/alert.service';
import { JurisdictionService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { WindowService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { WorkbasketInputFilterService } from '../../services/workbasket/workbasket-input-filter.service';
import { ConditionalShowModule } from '../../directives/conditional-show/conditional-show.module';
import { DatetimePickerRangeModuleV20 } from '../palette/datetime-picker-range/datetime-picker-range.module';
import { PaletteModule } from '../palette/palette.module';
import { WorkbasketFiltersComponent } from './workbasket-filters.component';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    CoreWorkbasketFiltersModule,
    ConditionalShowModule,
    DatetimePickerRangeModuleV20,
    PaletteModule
  ],
  declarations: [WorkbasketFiltersComponent],
  exports: [WorkbasketFiltersComponent],
  providers: [
    WorkbasketInputFilterService,
    JurisdictionService,
    AlertService,
    WindowService,
    { provide: WORKBASKET_INPUT_SOURCE, useExisting: WorkbasketInputFilterService },
    { provide: WORKBASKET_JURISDICTION, useExisting: JurisdictionService },
    { provide: WORKBASKET_ALERTS, useExisting: AlertService },
    { provide: WORKBASKET_FILTER_STORAGE, useExisting: WindowService }
  ]
})
export class WorkbasketFiltersModule {}
