import { FieldReadModule } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { RpxTranslatePipe, RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { DashPipe } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { DatePipe } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { FieldLabelPipe } from './field-label.pipe';
import { FirstErrorPipe } from './first-error.pipe';
import { IsCompoundPipe } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { IsMandatoryPipe } from './is-mandatory.pipe';
import { IsReadOnlyAndNotCollectionPipe } from './is-read-only-and-not-collection.pipe';
import { IsReadOnlyPipe } from './is-read-only.pipe';

@NgModule({
  imports: [
    FieldReadModule,
    CommonModule,
    RpxTranslationModule.forChild()
  ],
  declarations: [
    FieldLabelPipe,
    FirstErrorPipe,
    IsMandatoryPipe,
    IsReadOnlyPipe,
    IsReadOnlyAndNotCollectionPipe
  ],
  exports: [
    DatePipe,
    FieldLabelPipe,
    FirstErrorPipe,
    IsCompoundPipe,
    IsMandatoryPipe,
    IsReadOnlyPipe,
    IsReadOnlyAndNotCollectionPipe,
    DashPipe
  ],
  providers:[
    IsCompoundPipe,
    RpxTranslatePipe
  ]
})
export class PaletteUtilsModule {}
