import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { CaseReferenceModule } from '@hmcts/rpx-xui-core-lib/case/reference';
import { LinkedCasesFromTableComponent } from './lib/linked-cases/components/linked-cases-table/linked-cases-from-table.component';
import { LinkedCasesToTableComponent } from './lib/linked-cases/components/linked-cases-table/linked-cases-to-table.component';
import { ReadLinkedCasesFieldComponent } from './lib/linked-cases/read-linked-cases-field.component';
import { LinkedCasesReasonPipesModule } from './linked-cases-reason-pipes.module';

const declarations = [
  ReadLinkedCasesFieldComponent,
  LinkedCasesFromTableComponent,
  LinkedCasesToTableComponent
];

@NgModule({
  imports: [CommonModule, CaseReferenceModule, LinkedCasesReasonPipesModule],
  declarations,
  exports: declarations
})
export class LinkedCasesReadModule {}
