import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { AlertModule } from '@hmcts/rpx-xui-core-lib/case/editor-alert';
import { NotificationBannerModule } from '@hmcts/rpx-xui-core-lib/case/editor-notification-banner';

@NgModule({
  imports: [
    CommonModule,
    AlertModule,
    NotificationBannerModule
  ],
  exports: [
    AlertModule,
    NotificationBannerModule
  ]
})
export class BannersModule {}
