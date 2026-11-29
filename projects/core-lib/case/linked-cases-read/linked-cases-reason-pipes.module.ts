import { NgModule } from '@angular/core';
import { LinkCasesFromReasonValuePipe } from './lib/linked-cases/pipes/ccd-link-cases-from-reason-code.pipe';
import { LinkCasesReasonValuePipe } from './lib/linked-cases/pipes/ccd-link-cases-reason-code.pipe';

@NgModule({
  declarations: [LinkCasesFromReasonValuePipe, LinkCasesReasonValuePipe],
  exports: [LinkCasesFromReasonValuePipe, LinkCasesReasonValuePipe]
})
export class LinkedCasesReasonPipesModule {}
