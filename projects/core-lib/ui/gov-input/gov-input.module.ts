import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { FormLabelModule } from '@hmcts/rpx-xui-core-lib/ui/form-label';
import { GovUkInputComponent } from './components/gov-uk-input/gov-uk-input.component';
import { GovUkErrorMessageComponent } from './components/gov-uk-error-message/gov-uk-error-message.component';
@NgModule({declarations: [GovUkInputComponent, GovUkErrorMessageComponent], imports: [CommonModule, ReactiveFormsModule, RpxTranslationModule, FormLabelModule], exports: [GovUkInputComponent, FormLabelModule, GovUkErrorMessageComponent]})
export class GovInputModule {}
