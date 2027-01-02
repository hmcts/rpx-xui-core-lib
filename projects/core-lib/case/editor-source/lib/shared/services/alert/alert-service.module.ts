import { NgModule } from '@angular/core';
import { AlertService } from '@hmcts/rpx-xui-core-lib/case/feedback';

/** Provides one Core alert service per importing feature injector. */
@NgModule({
  providers: [AlertService]
})
export class CoreAlertServiceModule {}
