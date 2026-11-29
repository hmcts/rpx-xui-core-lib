import { LinkedCasesReasonPipesModule } from '@hmcts/rpx-xui-core-lib/case/linked-cases-read';
import { SearchResultSortModule } from '@hmcts/rpx-xui-core-lib/case/search-data';
import { FieldReadModule } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { CaseReferenceModule } from '@hmcts/rpx-xui-core-lib/case/reference';
import { CcdCaseTitlePipe } from './case-title';
import { CcdCollectionTableCaseFieldsFilterPipe, ReadFieldsFilterPipe } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { CcdCYAPageLabelFilterPipe, CcdPageFieldsPipe, CcdTabFieldsPipe } from './complex';
import { EnumDisplayDescriptionPipe } from './generic/enum-display-description/enum-display-description.pipe';

const pipeDeclarations = [
  CcdCaseTitlePipe,
  CcdCYAPageLabelFilterPipe,
  CcdTabFieldsPipe,
  CcdPageFieldsPipe,
  EnumDisplayDescriptionPipe
];

@NgModule({
  imports: [
    LinkedCasesReasonPipesModule,
    SearchResultSortModule,
    FieldReadModule,
    CommonModule,
    CaseReferenceModule,
  ],
  declarations: [
    ...pipeDeclarations
  ],
  exports: [
    LinkedCasesReasonPipesModule,
    SearchResultSortModule,
    ...pipeDeclarations,
    CcdCollectionTableCaseFieldsFilterPipe, ReadFieldsFilterPipe,
    CaseReferenceModule,
  ]
})
export class PipesModule {}
