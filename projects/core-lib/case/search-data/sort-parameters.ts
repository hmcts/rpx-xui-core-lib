import { SortOrder } from '@hmcts/rpx-xui-core-lib/case/models';
import { SearchResultViewItemComparator } from './search-result-view-item-comparator';

export class SortParameters {

  public comparator: SearchResultViewItemComparator;
  public sortOrder: SortOrder;

  constructor(comparator: SearchResultViewItemComparator, sortOrder: SortOrder) {
    this.comparator = comparator;
    this.sortOrder = sortOrder;
  }

}
