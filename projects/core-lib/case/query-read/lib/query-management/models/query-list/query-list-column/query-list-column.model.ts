import { SortOrder } from '@hmcts/rpx-xui-core-lib/case/models';

export interface QueryListColumn {
  name: string;
  displayName: string;
  sortOrder: SortOrder;
}
