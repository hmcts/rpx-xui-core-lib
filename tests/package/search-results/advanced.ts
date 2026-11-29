import { Component, importProvidersFrom } from '@angular/core';
import { Routes } from '@angular/router';
import { PaymentLibModule } from '@hmcts/ccpay-web-component';
import { MediaViewerModule } from '@hmcts/media-viewer';
import { CaseFileViewService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { SearchResultModule, SearchResultView } from '@hmcts/rpx-xui-core-lib/case/search-results';
import { ResultsPage } from './results-page';

@Component({
  imports: [SearchResultModule],
  template: `
    <h1>Advanced read fixture</h1>
    <ccd-search-result
      [jurisdiction]="jurisdiction" [caseType]="caseType" [caseFilterFG]="fg"
      [resultView]="resultView" [paginationMetadata]="paginationMetadata" [page]="page"
      [metadataFields]="metadataFields"
      caseLinkUrlTemplate="/cases/case-details/jurisdiction_id/caseType_id/case_id"
    ></ccd-search-result>
  `
})
class AdvancedPage extends ResultsPage {
  override resultView = Object.assign(new SearchResultView(), {
    columns: [
      { case_field_id: '[CASE_REFERENCE]', case_field_type: { id: 'Text', type: 'Text' }, label: 'Reference', order: 1 },
      { case_field_id: 'history', case_field_type: { id: 'CaseHistoryViewer', type: 'CaseHistoryViewer' }, label: 'History cell', order: 2 }
    ],
    results: [{
      case_id: '1111222233334444',
      case_fields: { history: [{
        id: 'opened', event_name: 'Case opened', timestamp: '2026-01-03T10:00:00Z',
        state_id: 'Open', user_first_name: 'Test', user_last_name: 'User'
      }] }
    }]
  });
  override paginationMetadata = { totalResultsCount: 1, totalPagesCount: 1 };
}

export const advancedRoutes: Routes = [{
  path: '',
  component: AdvancedPage,
  // This route exercises rendering with host-owned vendor providers. Its HTTP scope is vendor-controlled.
  providers: [importProvidersFrom(PaymentLibModule, MediaViewerModule), CaseFileViewService]
}];
