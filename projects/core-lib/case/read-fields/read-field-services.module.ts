import { NgModule } from '@angular/core';
import { YesNoService } from './lib/shared/components/palette/yes-no/yes-no.service';
import { CommonDataService } from './lib/shared/services/common-data-service/common-data-service';
import { JurisdictionService } from './lib/shared/services/jurisdiction/jurisdiction.service';
import { WindowService } from './lib/shared/services/window/window.service';

@NgModule({ providers: [YesNoService, CommonDataService, JurisdictionService, WindowService] })
export class ReadFieldServicesModule {}
