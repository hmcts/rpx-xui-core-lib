import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { NgxPaginationModule, PaginatePipe } from 'ngx-pagination';
import { RpxTranslationModule, RpxTranslationPipeModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { PaginationComponent } from './pagination.component';

@NgModule({
  imports: [
    CommonModule,
    NgxPaginationModule,
    RpxTranslationPipeModule
  ],
  declarations: [
    PaginationComponent
  ],
  exports: [
    PaginationComponent,
    PaginatePipe
  ],
})
export class PaginationViewModule {}

@NgModule({
  imports: [PaginationViewModule, RpxTranslationModule.forChild()],
  exports: [PaginationViewModule]
})
export class PaginationModule {}
