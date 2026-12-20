import { A11yModule } from '@angular/cdk/a11y';
import { OverlayModule } from '@angular/cdk/overlay';
import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import {
  NgxMatDatepickerActions,
  NgxMatDatepickerApply,
  NgxMatDatepickerInput,
  NgxMatDatepickerToggle,
  NgxMatDatetimepicker
} from '@ngxmc/datetime-picker';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { FormatTranslatorService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { PaletteUtilsModule } from '../utils/utils.module';
import { DatetimePickerComponent } from './datetime-picker.component';

@NgModule({
  imports: [
    A11yModule,
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatInputModule,
    NgxMatDatepickerActions,
    NgxMatDatepickerApply,
    NgxMatDatepickerInput,
    NgxMatDatepickerToggle,
    NgxMatDatetimepicker,
    OverlayModule,
    PaletteUtilsModule,
    ReactiveFormsModule,
    RpxTranslationModule.forChild()
  ],
  declarations: [DatetimePickerComponent],
  exports: [
    DatetimePickerComponent,
    NgxMatDatepickerActions,
    NgxMatDatepickerApply,
    NgxMatDatepickerInput,
    NgxMatDatepickerToggle,
    NgxMatDatetimepicker
  ],
  providers: [FormatTranslatorService, { provide: MAT_DATE_LOCALE, useValue: 'en-GB' }]
})
export class DatetimePickerModule {}
