import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { DefinitionsModule } from '@hmcts/rpx-xui-core-lib/case/definitions';
import { RpxTranslationPipeModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { CreateCaseFiltersComponent } from './create-case-filters.component';

@NgModule({
    imports: [
        CommonModule,
        FormsModule,
        ReactiveFormsModule,
        DefinitionsModule,
        RpxTranslationPipeModule
    ],
    declarations: [
        CreateCaseFiltersComponent
    ],
    exports: [
        CreateCaseFiltersComponent
    ]
})

export class CreateCaseFiltersModule {}
