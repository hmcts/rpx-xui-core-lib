import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { ConditionalShowModule } from '../../directives/conditional-show/conditional-show.module';
import { CaseFieldService } from '../../services/case-fields/case-field.service';
import { DefinitionsService } from '../../services/definitions/definitions.service';
import { JurisdictionService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { OrderService } from '../../services/order/order.service';
import { SearchService } from '@hmcts/rpx-xui-core-lib/case/search-data';
import { WindowService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { PaletteModule } from '../palette/palette.module';

import { SearchFiltersWrapperComponent } from './search-filters-wrapper.component';
import { SearchFiltersComponent } from './search-filters.component';

@NgModule({
    imports: [
        CommonModule,
        FormsModule,
        ReactiveFormsModule,
        PaletteModule,
        ConditionalShowModule,
        RpxTranslationModule.forChild()
    ],
    declarations: [
        SearchFiltersComponent,
        SearchFiltersWrapperComponent
    ],
    exports: [
        SearchFiltersWrapperComponent
    ],
    providers: [
        CaseFieldService,
        SearchService,
        OrderService,
        JurisdictionService,
        DefinitionsService,
        WindowService
    ]
})
export class SearchFiltersModule {}
