import { FieldReadModule } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { CurrencyPipe } from '@angular/common';
import { NgModule } from '@angular/core';
import { FieldsUtils } from '../../services/fields/fields.utils';
import { LabelSubstitutorDirective } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { PlaceholderService } from '@hmcts/rpx-xui-core-lib/case/read-fields';

@NgModule({
  imports: [FieldReadModule],

  exports: [
    LabelSubstitutorDirective
  ],
  providers: [
    FieldsUtils,
    CurrencyPipe,
    PlaceholderService
  ]
})
export class LabelSubstitutorModule {}
