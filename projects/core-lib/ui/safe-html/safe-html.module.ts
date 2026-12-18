import { NgModule } from '@angular/core';
import { SafeHtmlDirective } from './safe-html.directive';

@NgModule({ declarations: [SafeHtmlDirective], exports: [SafeHtmlDirective] })
export class SafeHtmlModule {}
