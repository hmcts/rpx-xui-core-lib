import { FieldReadModule, provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MarkdownModule } from 'ngx-markdown';
import { PipesModule } from '../../../pipes';
import { MarkdownComponent } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RouterLinkComponent } from './routerlink.component';
import { RouterModule } from '@angular/router';

@NgModule({
  declarations: [
    RouterLinkComponent
  ],
  imports: [
    FieldReadModule,
    CommonModule,
    ReactiveFormsModule,
    PipesModule,
    MarkdownModule,
    RouterModule
  ],
  providers: [provideCoreMarkdown()],
  exports: [
    MarkdownComponent,
    RouterLinkComponent
  ],
})
export class MarkdownComponentModule {}
