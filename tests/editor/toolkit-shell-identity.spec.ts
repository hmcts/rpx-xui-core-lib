import { describe, expect, it } from 'vitest';
import { AlertModule as CoreAlertModule } from '@hmcts/rpx-xui-core-lib/case/editor-alert';
import { BodyModule as CoreBodyModule } from '@hmcts/rpx-xui-core-lib/case/editor-body';
import { NotificationBannerModule as CoreNotificationBannerModule } from '@hmcts/rpx-xui-core-lib/case/editor-notification-banner';
import { AlertModule as EditorAlertModule } from '../../projects/core-lib/case/editor-source/lib/components/banners/alert';
import { NotificationBannerModule as EditorNotificationBannerModule } from '../../projects/core-lib/case/editor-source/lib/components/banners/notification-banner';
import { BodyModule as EditorBodyModule } from '../../projects/core-lib/case/editor-source/lib/components/body';

export const registered = true;

describe('Toolkit shell entry identity', () => {
  it('keeps existing editor module imports identical to the selective Core entries', () => {
    expect(EditorBodyModule).toBe(CoreBodyModule);
    expect(EditorAlertModule).toBe(CoreAlertModule);
    expect(EditorNotificationBannerModule).toBe(CoreNotificationBannerModule);
  });
});
