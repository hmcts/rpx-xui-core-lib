import { A11yModule } from '@angular/cdk/a11y';
import { OverlayModule } from '@angular/cdk/overlay';
import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { RpxTranslatePipe, RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { FormatTranslatorService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CoreDateTimeFirstErrorPipe } from './first-error.pipe';
import { CoreDateTimeFieldLabelPipe } from './field-label.pipe';
import { CoreDateTimePanelModule } from './core-date-time-panel.module';
import { DatetimePickerComponentV22 } from './datetime-picker.component';

@NgModule({
  imports: [
    A11yModule,
    CommonModule,
    CoreDateTimePanelModule,
    MatDatepickerModule,
    OverlayModule,
    ReactiveFormsModule,
    RpxTranslationModule.forChild()
  ],
  declarations: [DatetimePickerComponentV22, CoreDateTimeFirstErrorPipe, CoreDateTimeFieldLabelPipe],
  exports: [CoreDateTimePanelModule, DatetimePickerComponentV22],
  providers: [FormatTranslatorService, RpxTranslatePipe, { provide: MAT_DATE_LOCALE, useValue: 'en-GB' }]
})
export class DatetimePickerModuleV22 {}
