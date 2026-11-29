import { AlertComponent, AlertIconClassPipe, AlertMessageType, AlertModule } from '@hmcts/rpx-xui-core-lib/case/editor-alert';
import { BodyComponent, BodyModule } from '@hmcts/rpx-xui-core-lib/case/editor-body';
import { NotificationBannerComponent, NotificationBannerConfig, NotificationBannerHeaderClass, NotificationBannerModule, NotificationBannerType } from '@hmcts/rpx-xui-core-lib/case/editor-notification-banner';
import { FooterComponent, FootersModule } from '@hmcts/rpx-xui-core-lib/case/editor-footer';

const notification: NotificationBannerConfig = {
  bannerType: NotificationBannerType.INFORMATION,
  headingText: 'Notice',
  description: 'Details',
  showLink: false,
  headerClass: NotificationBannerHeaderClass.INFORMATION,
};

const publicEntries = [
  BodyComponent, BodyModule,
  AlertComponent, AlertIconClassPipe, AlertMessageType, AlertModule,
  NotificationBannerComponent, NotificationBannerModule, notification,
  FooterComponent, FootersModule,
];

export { publicEntries };
