import { InjectionToken, Type } from '@angular/core';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';

export interface ReadFieldResolver {
  resolve(field: CaseField): Type<unknown> | Promise<Type<unknown>>;
}

export const READ_FIELD_RESOLVER = new InjectionToken<ReadFieldResolver>('CCD read field resolver');
