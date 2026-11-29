import { FieldReadModule } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { LoadingSpinnerComponent } from '@hmcts/rpx-xui-core-lib/case/read-fields';

@NgModule({
  imports: [
    FieldReadModule,
    CommonModule,
    RpxTranslationModule.forChild()
  ],

  exports: [
    LoadingSpinnerComponent
  ],
})
export class LoadingSpinnerModule { }
