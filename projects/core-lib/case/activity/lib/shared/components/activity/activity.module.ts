import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { RouterModule } from '@angular/router';
import { RpxTranslationModule, RpxTranslationPipeModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { ActivityPollingService } from '../../services/activity/activity.polling.service';
import { ActivityService } from '../../services/activity/activity.service';
import { SessionStorageService } from '@hmcts/rpx-xui-core-lib/browser/session-storage';
import { ActivityBannerComponent } from './activity-banner/activity-banner.component';
import { ActivityIconComponent } from './activity-icon/activity-icon.component';
import { ActivityComponent } from './activity.component';

@NgModule({
    imports: [
        CommonModule,
        RouterModule,
        RpxTranslationPipeModule
    ],
    declarations: [
        ActivityComponent,
        ActivityBannerComponent,
        ActivityIconComponent,
    ],
    exports: [
        ActivityComponent,
        ActivityBannerComponent,
        ActivityIconComponent,
    ],
    providers: [
        ActivityService,
        ActivityPollingService,
        SessionStorageService,
    ]
})
export class ActivityViewModule {}

@NgModule({
  imports: [ActivityViewModule, RpxTranslationModule.forChild()],
  exports: [ActivityViewModule]
})
export class ActivityModule {}
