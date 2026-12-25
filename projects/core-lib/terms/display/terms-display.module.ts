import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { SafeHtmlModule } from '@hmcts/rpx-xui-core-lib/ui/safe-html';
import { TermsAndConditionsComponent } from './terms-and-conditions.component';
import { TcDisplayHtmlComponent } from './tc-display/tc-display-html/tc-display-html.component';
import { TcDisplayPlainComponent } from './tc-display/tc-display-plain/tc-display-plain.component';

@NgModule({ declarations: [TermsAndConditionsComponent, TcDisplayHtmlComponent, TcDisplayPlainComponent], imports: [CommonModule, RpxTranslationModule, SafeHtmlModule], exports: [TermsAndConditionsComponent, TcDisplayHtmlComponent, TcDisplayPlainComponent] })
export class TermsDisplayModule {}
