import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { DefinitionsModule } from '@hmcts/rpx-xui-core-lib/case/definitions';
import { WorkbasketFiltersModule } from '../workbasket-filters';
import { CaseListFiltersComponent } from './case-list-filters.component';

@NgModule({
    imports: [
        CommonModule,
        DefinitionsModule,
        WorkbasketFiltersModule
    ],
    declarations: [
        CaseListFiltersComponent,
    ],
    exports: [
        CaseListFiltersComponent,
    ]
})
export class CaseListFiltersModule {}
