import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { RouterModule } from '@angular/router';
import { FieldReadModule } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslationPipeModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { QueryAttachmentsReadComponent } from './lib/query-management/components/query-attachments-read/query-attachments-read.component';
import { QueryDetailsComponent } from './lib/query-management/components/query-details/query-details.component';
import { QueryListComponent } from './lib/query-management/components/query-list/query-list.component';
import { ReadQueryManagementFieldComponent } from './lib/query-management/read-query-management-field.component';

const declarations = [
  ReadQueryManagementFieldComponent,
  QueryAttachmentsReadComponent,
  QueryDetailsComponent,
  QueryListComponent
];

@NgModule({
  imports: [CommonModule, RouterModule, FieldReadModule, RpxTranslationPipeModule],
  declarations,
  exports: declarations
})
export class QueryReadModule {}
