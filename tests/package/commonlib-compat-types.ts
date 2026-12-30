import { COMMON_COMPONENTS, ExuiCommonLibModule, GOV_UI_COMPONENTS } from '@hmcts/rpx-xui-core-lib/commonlib';
import type { Type } from '@angular/core';

export const commonlibModuleType: typeof ExuiCommonLibModule = ExuiCommonLibModule;
export const commonComponentsType: readonly Type<unknown>[] = COMMON_COMPONENTS;
export const govUiComponentsType: readonly Type<unknown>[] = GOV_UI_COMPONENTS;
