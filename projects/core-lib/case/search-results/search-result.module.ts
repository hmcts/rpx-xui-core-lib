import { CommonModule, CurrencyPipe } from '@angular/common';
import { NgModule } from '@angular/core';
import { RouterModule } from '@angular/router';
import { NgxPaginationModule } from 'ngx-pagination';
import { BrowserService } from '@hmcts/rpx-xui-core-lib/browser/user-agent';
import { ActivityViewModule } from '@hmcts/rpx-xui-core-lib/case/activity';
import { FieldsUtils, FormatTranslatorService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
  FieldReadModule, PlaceholderService, ReadFieldServicesModule
} from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { CaseReferenceModule, CaseReferencePipe } from '@hmcts/rpx-xui-core-lib/case/reference';
import { SearchResultSortModule, SearchResultViewItemComparatorFactory } from '@hmcts/rpx-xui-core-lib/case/search-data';
import { RpxTranslationPipeModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { PaginationViewModule } from '@hmcts/rpx-xui-core-lib/ui/ccd-pagination';
import { SearchResultComponent } from './lib/shared/components/search-result/search-result.component';

@NgModule({
  imports: [
    CommonModule, RouterModule, NgxPaginationModule,
    ActivityViewModule, CaseReferenceModule, FieldReadModule, ReadFieldServicesModule, SearchResultSortModule, PaginationViewModule,
    RpxTranslationPipeModule
  ],
  declarations: [SearchResultComponent],
  exports: [SearchResultComponent],
  providers: [
    SearchResultViewItemComparatorFactory, BrowserService, CaseReferencePipe, CurrencyPipe, FieldsUtils,
    PlaceholderService, FormatTranslatorService
  ]
})
export class SearchResultModule {}
