import {CommonModule} from '@angular/common';
import {NgModule} from '@angular/core';
import {ReactiveFormsModule} from '@angular/forms';
import {RpxTranslationModule} from '@hmcts/rpx-xui-core-lib/i18n';
import {FormGroupModule} from '@hmcts/rpx-xui-core-lib/ui/form-group';
import {GovInputModule} from '@hmcts/rpx-xui-core-lib/ui/gov-input';
import {GovUkDateComponent} from './gov-uk-date/gov-uk-date.component';
@NgModule({declarations:[GovUkDateComponent],imports:[CommonModule,ReactiveFormsModule,RpxTranslationModule,GovInputModule,FormGroupModule],exports:[GovUkDateComponent,FormGroupModule]})
export class GovDateModule {}
