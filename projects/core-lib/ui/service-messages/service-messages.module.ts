import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { SafeHtmlModule } from '@hmcts/rpx-xui-core-lib/ui/safe-html';
import { ServiceMessageComponent } from './service-message.component';
import { ServiceMessagesComponent } from './service-messages.component';

@NgModule({ declarations: [ServiceMessageComponent, ServiceMessagesComponent], imports: [CommonModule, RpxTranslationModule.forChild(), SafeHtmlModule], exports: [ServiceMessageComponent, ServiceMessagesComponent] })
export class ServiceMessagesModule {}
