import { AsyncPipe } from '@angular/common';
import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { AbstractAppConfig, HttpService, LoadingService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { RequestOptionsBuilder, SearchService, SearchView } from '@hmcts/rpx-xui-core-lib/case/search-results';
import { SortOrder } from '@hmcts/rpx-xui-core-lib/case/models';
import { firstValueFrom } from 'rxjs';

@Component({
  imports: [AsyncPipe],
  template: `
    <h1>Search requests fixture</h1>
    <button type="button" (click)="request('get')">Run legacy search</button>
    <button type="button" (click)="request('post')">Run elastic search</button>
    <button type="button" (click)="request('pagination')">Get pagination metadata</button>
    <button type="button" (click)="holdLoading()">Hold unrelated loading</button>
    <button type="button" (click)="releaseLoading()">Release unrelated loading</button>
    <output data-testid="loading">{{ (loading.isLoading | async) ? 'busy' : 'idle' }}</output>
    <output data-testid="response">{{ response }}</output>
  `
})
export class RequestsPage {
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly config = inject(AbstractAppConfig);
  private readonly http = inject(HttpService);
  private readonly requestOptionsBuilder = inject(RequestOptionsBuilder);
  private readonly search = inject(SearchService);
  private otherToken?: string;
  readonly loading = inject(LoadingService);
  response = '';

  async request(method: 'get' | 'post' | 'pagination'): Promise<void> {
    const metadata = { page: 2, state: 'Open' };
    const fields = { party: '  O’Neill  ', empty: ' ' };
    const view: SearchView = 'WORKBASKET';
    this.response = '';
    try {
      const result = await firstValueFrom(method === 'get'
        ? this.search.search('TEST', 'Sample', metadata, fields, view)
        : method === 'post'
          ? this.search.searchCases('Sample', metadata, fields, view, { column: 'party', order: SortOrder.DESCENDING })
          : this.findPaginationMetadata(metadata, fields));
      this.response = JSON.stringify(result);
    } catch {
      this.response = 'Search failed';
    }
    this.changeDetector.markForCheck();
  }

  // As in the MC SearchFilterService pagination caller, the host injects the public builder and omits page.
  private findPaginationMetadata(metadata: { state: string; page: number }, fields: object) {
    const url = `${this.config.getCaseDataUrl()}/caseworkers/:uid/jurisdictions/TEST/case-types/Sample/cases/pagination_metadata`;
    return this.http.get(url, this.requestOptionsBuilder.buildOptions({ state: metadata.state }, fields));
  }

  holdLoading(): void {
    this.otherToken = this.loading.register();
  }

  releaseLoading(): void {
    if (this.otherToken) this.loading.unregister(this.otherToken);
  }
}
