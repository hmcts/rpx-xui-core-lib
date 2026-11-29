import { type Provider } from '@angular/core';
import { GovUiService } from '@hmcts/rpx-xui-core-lib/ui/form-group';

const service: GovUiService = new GovUiService();
const provider: Provider = GovUiService;
void [service, provider];
