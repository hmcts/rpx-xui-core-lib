import { A11yModule } from '@angular/cdk/a11y';
import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { CoreDateTimePanelComponent } from './core-date-time-panel.component';

/** Panel-only entry for hosts that provide their own date-picker wrapper. */
@NgModule({
  imports: [A11yModule, CommonModule, MatDatepickerModule, RpxTranslationModule.forChild()],
  declarations: [CoreDateTimePanelComponent],
  exports: [CoreDateTimePanelComponent]
})
export class CoreDateTimePanelModule {}
