import { Pipe, PipeTransform } from '@angular/core';
import { SortOrder } from '@hmcts/rpx-xui-core-lib/case/models';
import { SearchResultViewItem } from './search-result-view-item.model';
import { SortParameters } from './sort-parameters';

@Pipe({
  name: 'ccdSortSearchResult',
  standalone: false
})
export class SortSearchResultPipe implements PipeTransform {

  public transform(searchResults: SearchResultViewItem[], sortParameters: SortParameters) {

    if (searchResults === undefined || sortParameters === undefined) {
      return searchResults;
    }
    return searchResults.sort(
      (a, b) => {
        return sortParameters.comparator.compare(a, b)
                  * (sortParameters.sortOrder === SortOrder.DESCENDING ? 1 : -1);
      }
    );
  }

}
