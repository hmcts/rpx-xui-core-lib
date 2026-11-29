import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { RpxTranslationPipeModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { CaseFlagSummaryListComponent } from './lib/case-flag/components/case-flag-summary-list/case-flag-summary-list.component';
import { CaseFlagTableComponent } from './lib/case-flag/components/case-flag-table/case-flag-table.component';
import { FlagFieldDisplayPipe } from './lib/case-flag/pipes/flag-field-display.pipe';
import { ReadCaseFlagFieldComponent } from './lib/case-flag/read-case-flag-field.component';

const declarations = [
  ReadCaseFlagFieldComponent,
  CaseFlagSummaryListComponent,
  CaseFlagTableComponent,
  FlagFieldDisplayPipe
];

@NgModule({
  imports: [CommonModule, RpxTranslationPipeModule],
  declarations,
  exports: declarations
})
export class FlagsReadModule {}
