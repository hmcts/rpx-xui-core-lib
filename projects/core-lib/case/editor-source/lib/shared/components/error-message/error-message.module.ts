import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { ActivityModule } from '@hmcts/rpx-xui-core-lib/case/activity';
import { ErrorMessageComponent } from './error-message.component';

@NgModule({
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterModule,
    ActivityModule,
    RpxTranslationModule.forChild()
  ],
  declarations: [
    ErrorMessageComponent
  ],
  exports: [
    ErrorMessageComponent
  ]
})
export class EventMessageModule {}
