import { importProvidersFrom } from '@angular/core';
import { Routes } from '@angular/router';
import { PaymentLibModule } from '@hmcts/ccpay-web-component';
import { MediaViewerModule } from '@hmcts/media-viewer';
import { CaseFileViewService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { HistoryPage } from './history';

export const vendorRoutes: Routes = [{
  path: '',
  component: HistoryPage,
  // The host owns these vendor providers, including the HTTP scope they configure.
  providers: [importProvidersFrom(PaymentLibModule, MediaViewerModule), CaseFileViewService]
}];
