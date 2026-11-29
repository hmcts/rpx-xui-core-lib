import { Injectable, Type } from '@angular/core';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { basicReadComponent, readFieldKind, ReadFieldResolver } from '@hmcts/rpx-xui-core-lib/case/read-fields';

@Injectable()
export class SearchResultReadResolver implements ReadFieldResolver {
  public resolve(field: CaseField): Type<unknown> | Promise<Type<unknown>> {
    const kind = readFieldKind(field);
    const component = basicReadComponent(kind);
    if (component) return component;

    // The host owns the injected services and external feature registrations.
    // Loading a declaration must not create a second payment client or viewer store.
    switch (kind) {
      case 'case-file-view':
        return import('@hmcts/rpx-xui-core-lib/case/file-view-read').then(group => group.CaseFileViewFieldComponent);
      case 'case-payment-history':
      case 'ways-to-pay':
        return import('@hmcts/rpx-xui-core-lib/case/payment-read').then(group =>
          kind === 'ways-to-pay' ? group.WaysToPayFieldComponent : group.CasePaymentHistoryViewerFieldComponent);
      case 'linked-cases':
        return import('@hmcts/rpx-xui-core-lib/case/linked-cases-read').then(group => group.ReadLinkedCasesFieldComponent);
      case 'query-management':
        return import('@hmcts/rpx-xui-core-lib/case/query-read').then(group => group.ReadQueryManagementFieldComponent);
      case 'case-history':
        return import('@hmcts/rpx-xui-core-lib/case/history-read').then(group => group.CaseHistoryViewerFieldComponent);
      case 'flag-launcher':
        return import('@hmcts/rpx-xui-core-lib/case/flags-read').then(group => group.ReadCaseFlagFieldComponent);
      default:
        throw new Error('Unknown read field kind: ' + kind);
    }
  }
}
