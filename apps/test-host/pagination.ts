import { CommonModule, registerLocaleData } from '@angular/common';
import { Component, importProvidersFrom, LOCALE_ID } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { NgxPaginationModule } from 'ngx-pagination';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { HmctsPaginationModule } from '@hmcts/rpx-xui-core-lib/ui/hmcts-pagination';
import { PaginationModule } from '@hmcts/rpx-xui-core-lib/ui/pagination';
import { PaginationModule as CcdPaginationModule } from '@hmcts/rpx-xui-core-lib/ui/ccd-pagination';
import germanLocale from '@angular/common/locales/de';

registerLocaleData(germanLocale);

@Component({
  selector: 'core-german-ccd-pagination-fixture',
  standalone: true,
  imports: [CommonModule, CcdPaginationModule],
  providers: [{ provide: LOCALE_ID, useValue: 'de-DE' }],
  template: `<section aria-label="Toolkit German pagination">
    <ul><li *ngFor="let item of items | paginate: { itemsPerPage: 1, currentPage: page, id: 'toolkit-german-pages' }">{{ item }}</li></ul>
    <ccd-pagination id="toolkit-german-pages" [maxSize]="9" [autoHide]="false"
      [navigationLabel]="'Toolkit German page controls'" />
  </section>`,
})
class GermanCcdPaginationFixture {
  readonly items = Array.from({ length: 1000 }, (_, index) => `German item ${index + 1}`);
  readonly page = 1;
}

@Component({
  selector: 'core-ccd-pagination-parity',
  standalone: true,
  imports: [CommonModule, CcdPaginationModule, GermanCcdPaginationFixture],
  template: `<main>
    <h2>Toolkit CCD pagination parity fixture</h2>
    <section aria-label="Toolkit simple pagination">
      <ul><li *ngFor="let item of hundredItems | paginate: { itemsPerPage: 30, currentPage: 1, id: 'toolkit-simple-pages' }">{{ item }}</li></ul>
      <ccd-pagination id="toolkit-simple-pages" [maxSize]="9" [autoHide]="false"
        [navigationLabel]="'Toolkit simple page controls'" />
    </section>
    <section aria-label="Toolkit comma pagination">
      <ul><li *ngFor="let item of thousandItems | paginate: { itemsPerPage: 1, currentPage: 1, id: 'toolkit-comma-pages' }">{{ item }}</li></ul>
      <ccd-pagination id="toolkit-comma-pages" [maxSize]="9" [autoHide]="false"
        [navigationLabel]="'Toolkit comma page controls'" />
    </section>
    <core-german-ccd-pagination-fixture />
    <section aria-label="Toolkit end ellipsis pagination">
      <ul><li *ngFor="let item of hundredItems | paginate: { itemsPerPage: 10, currentPage: edgePage, id: 'toolkit-edge-pages' }">{{ item }}</li></ul>
      <ccd-pagination id="toolkit-edge-pages" [maxSize]="9" [autoHide]="false"
        [navigationLabel]="'Toolkit end ellipsis controls'" (pageChange)="edgePage = $event" />
      <button type="button" (click)="edgePage = 10">Set final edge page</button>
      <button type="button" (click)="edgePage = 1">Set first edge page</button>
    </section>
    <section aria-label="Toolkit double ellipsis pagination">
      <ul><li *ngFor="let item of hundredItems | paginate: { itemsPerPage: 1, currentPage: 50, id: 'toolkit-double-pages' }">{{ item }}</li></ul>
      <ccd-pagination id="toolkit-double-pages" [maxSize]="9" [autoHide]="false"
        [navigationLabel]="'Toolkit double ellipsis controls'" />
    </section>
    <section aria-label="Toolkit growing collection pagination">
      <ul><li *ngFor="let item of growingItems | paginate: { itemsPerPage: 10, currentPage: 1, id: 'toolkit-growing-pages' }">{{ item }}</li></ul>
      <ccd-pagination id="toolkit-growing-pages" [maxSize]="9" [autoHide]="false"
        [navigationLabel]="'Toolkit growing collection controls'" />
      <button type="button" (click)="growCollection()">Add one Toolkit item</button>
    </section>
    <section aria-label="Toolkit current page pagination">
      <ul><li *ngFor="let item of hundredItems | paginate: { itemsPerPage: 10, currentPage: $any(externalPage), id: 'toolkit-current-pages' }">{{ item }}</li></ul>
      <ccd-pagination id="toolkit-current-pages" [maxSize]="9" [autoHide]="false"
        [navigationLabel]="'Toolkit current page controls'" (pageChange)="externalPage = $event" />
      <output data-testid="toolkit-external-page">{{ externalPage }}</output>
      <button type="button" (click)="externalPage = 2">Set current page to number two</button>
      <button type="button" (click)="externalPage = '2'">Set current page to string two</button>
    </section>
    <section aria-label="Toolkit controls before pipe">
      <ccd-pagination id="toolkit-before-pipe" [maxSize]="9" [autoHide]="false"
        [navigationLabel]="'Toolkit controls before pipe'" (pageChange)="beforePipePage = $event" />
      <ul><li *ngFor="let item of hundredItems | paginate: { itemsPerPage: 10, currentPage: beforePipePage, id: 'toolkit-before-pipe' }">{{ item }}</li></ul>
      <output data-testid="toolkit-before-pipe-page">{{ beforePipePage }}</output>
    </section>
    <section aria-label="Toolkit independent pagination controls">
      <ul><li *ngFor="let item of hundredItems | paginate: { itemsPerPage: 10, currentPage: firstIndependentPage, id: 'toolkit-independent-first' }">{{ item }}</li></ul>
      <ccd-pagination id="toolkit-independent-first" [maxSize]="9" [autoHide]="false"
        [navigationLabel]="'Toolkit first independent controls'" (pageChange)="firstIndependentPage = $event" />
      <output data-testid="toolkit-first-independent-page">{{ firstIndependentPage }}</output>
      <ul><li *ngFor="let item of hundredItems | paginate: { itemsPerPage: 10, currentPage: secondIndependentPage, id: 'toolkit-independent-second' }">{{ item }}</li></ul>
      <ccd-pagination id="toolkit-independent-second" [maxSize]="9" [autoHide]="false"
        [navigationLabel]="'Toolkit second independent controls'" (pageChange)="secondIndependentPage = $event" />
      <output data-testid="toolkit-second-independent-page">{{ secondIndependentPage }}</output>
    </section>
    <section aria-label="Toolkit boolean pagination controls">
      <ul><li *ngFor="let item of oneItem | paginate: { itemsPerPage: 10, currentPage: 1, id: 'toolkit-auto-default' }">{{ item }}</li></ul>
      <ccd-pagination id="toolkit-auto-default" [navigationLabel]="'Toolkit auto-hide default'" />
      <ul><li *ngFor="let item of oneItem | paginate: { itemsPerPage: 10, currentPage: 1, id: 'toolkit-auto-literal' }">{{ item }}</li></ul>
      <ccd-pagination id="toolkit-auto-literal" autoHide="false" [navigationLabel]="'Toolkit auto-hide literal false'" />
      <ul><li *ngFor="let item of oneItem | paginate: { itemsPerPage: 10, currentPage: 1, id: 'toolkit-auto-state' }">{{ item }}</li></ul>
      <ccd-pagination id="toolkit-auto-state" [autoHide]="autoHideState" [navigationLabel]="'Toolkit auto-hide state'" />
      <button type="button" (click)="autoHideState = !autoHideState">Toggle Toolkit auto-hide</button>
      <ul><li *ngFor="let item of hundredItems | paginate: { itemsPerPage: 10, currentPage: 1, id: 'toolkit-direction-default' }">{{ item }}</li></ul>
      <ccd-pagination id="toolkit-direction-default" [navigationLabel]="'Toolkit direction default'" />
      <ul><li *ngFor="let item of hundredItems | paginate: { itemsPerPage: 10, currentPage: 1, id: 'toolkit-direction-literal' }">{{ item }}</li></ul>
      <ccd-pagination id="toolkit-direction-literal" directionLinks="false" [navigationLabel]="'Toolkit direction literal false'" />
      <ul><li *ngFor="let item of hundredItems | paginate: { itemsPerPage: 10, currentPage: 1, id: 'toolkit-responsive-literal' }">{{ item }}</li></ul>
      <ccd-pagination id="toolkit-responsive-literal" responsive="true" [navigationLabel]="'Toolkit responsive literal true'" />
    </section>
    <section aria-label="Toolkit custom pagination labels">
      <ul><li *ngFor="let item of hundredItems | paginate: { itemsPerPage: 10, currentPage: labelsPage, id: 'toolkit-custom-labels' }">{{ item }}</li></ul>
      <ccd-pagination id="toolkit-custom-labels" [maxSize]="9" [autoHide]="false"
        [navigationLabel]="'Toolkit label navigation'" [screenReaderPaginationLabel]="'Toolkit page list'"
        [screenReaderPageLabel]="'record'" [screenReaderCurrentLabel]="'Current Toolkit page'"
        [previousLabel]="'Back'" [nextLabel]="'Forward'" (pageChange)="labelsPage = $event" />
      <button type="button" (click)="labelsPage = 10">Set final custom label page</button>
    </section>
  </main>`,
})
class CcdPaginationParityGallery {
  readonly hundredItems = Array.from({ length: 100 }, (_, index) => `Toolkit item ${index + 1}`);
  readonly thousandItems = Array.from({ length: 1000 }, (_, index) => `Toolkit item ${index + 1}`);
  readonly oneItem = ['Single Toolkit item'];
  edgePage = 1;
  growingItems = [...this.hundredItems];
  externalPage: number | string = 1;
  beforePipePage = 1;
  firstIndependentPage = 1;
  secondIndependentPage = 1;
  autoHideState = false;
  labelsPage = 1;

  growCollection(): void {
    this.growingItems = [...this.growingItems, 'Toolkit item 101'];
  }
}

@Component({
  selector: 'core-test-host',
  imports: [CommonModule, NgxPaginationModule, HmctsPaginationModule, PaginationModule, CcdPaginationModule, CcdPaginationParityGallery],
  template: `<main>
    <h1>Pagination entries</h1>
    <core-ccd-pagination-parity *ngIf="toolkitPaginationMode" />
    <section aria-label="CCD list paging">
      <p *ngFor="let item of ccdItems | paginate: { itemsPerPage: 10, currentPage: ccdPage, id: 'ccd-list' }">{{ item }}</p>
      <ccd-pagination id="ccd-list" [previousLabel]="'Back'" [nextLabel]="'Forward'"
        [navigationLabel]="'CCD case list pagination'"
        [screenReaderPaginationLabel]="'CCD pages'" [responsive]="true" [maxSize]="5"
        (pageChange)="ccdPage = $event" (pageBoundsCorrection)="correctCcdPage($event)" />
      <output data-testid="ccd-page">{{ ccdPage }}</output>
      <output data-testid="ccd-bounds-page">{{ ccdBoundsPage }}</output>
      <button type="button" (click)="showOneCcdPage()">Show one page</button>
    </section>
    <section aria-label="CCD single-page auto-hide">
      <p *ngFor="let item of singleItem | paginate: { itemsPerPage: 10, currentPage: 1, id: 'ccd-single-hidden' }">{{ item }}</p>
      <ccd-pagination id="ccd-single-hidden" [autoHide]="true" [navigationLabel]="'CCD hidden-page pagination'" />
    </section>
    <section aria-label="CCD single-page visible">
      <p *ngFor="let item of singleItem | paginate: { itemsPerPage: 10, currentPage: 1, id: 'ccd-single-visible' }">{{ item }}</p>
      <ccd-pagination id="ccd-single-visible" [autoHide]="false" [responsive]="true"
        [navigationLabel]="'CCD visible-page pagination'" />
    </section>
    <section aria-label="CCD default labels">
      <p *ngFor="let item of items | paginate: { itemsPerPage: 10, currentPage: ccdDefaultPage, id: 'ccd-default-labels' }">{{ item }}</p>
      <ccd-pagination id="ccd-default-labels" [navigationLabel]="'CCD default labels'"
        [screenReaderPaginationLabel]="'CCD default pages'" (pageChange)="ccdDefaultPage = $event" />
    </section>
    <section aria-label="Search result paging">
      <xuilib-pagination [paginationId]="'search-pagination'" [navigationLabel]="'Search results pagination'" [moreItems]="moreItems" [firstRecord]="firstRecord"
        (previousPage)="record('previous', $event)" (nextPage)="record('next', $event)" />
      <output data-testid="generic-event">{{ lastEvent }}</output>
      <output data-testid="generic-page">{{ genericPage }}</output>
    </section>
    <section aria-label="HMCTS list paging">
      <p *ngFor="let item of items | paginate: { itemsPerPage: 10, currentPage: firstPage, id: 'first-list' }">{{ item }}</p>
      <xuilib-hmcts-pagination id="first-list" [navigationLabel]="'First list pagination'" [pageSize]="10" (pageChange)="firstPage = $event" />
      <output data-testid="hmcts-page">{{ firstPage }}</output>
    </section>
    <section aria-label="HMCTS second list paging">
      <p *ngFor="let item of items | paginate: { itemsPerPage: 10, currentPage: secondPage, id: 'second-list' }">{{ item }}</p>
      <xuilib-hmcts-pagination id="second-list" [navigationLabel]="'Second list pagination'" [pageSize]="10" (pageChange)="secondPage = $event" />
      <output data-testid="hmcts-second-page">{{ secondPage }}</output>
    </section>
    <section aria-label="HMCTS single result paging">
      <p *ngFor="let item of singleItem | paginate: { itemsPerPage: 10, currentPage: 1, id: 'single-list' }">{{ item }}</p>
      <xuilib-hmcts-pagination id="single-list" [navigationLabel]="'Single result pagination'" [pageSize]="10"
        [showPageNumbers]="false" [showResultCount]="false" />
    </section>
    <section aria-label="HMCTS empty list paging">
      <p *ngFor="let item of emptyItems | paginate: { itemsPerPage: 10, currentPage: 1, id: 'empty-list' }">{{ item }}</p>
      <xuilib-hmcts-pagination id="empty-list" [navigationLabel]="'Empty list pagination'" [pageSize]="10" />
      <button type="button" (click)="emptyItems = []">Show no results</button>
    </section>
    <section *ngIf="hmctsContractMode" aria-label="HMCTS contract list paging">
      <p *ngFor="let item of hmctsContractItems | paginate: { itemsPerPage: hmctsContractPageSize, currentPage: hmctsContractPage, id: hmctsContractId }">{{ item }}</p>
      <xuilib-hmcts-pagination [id]="hmctsContractId" [navigationLabel]="'HMCTS contract list pagination'"
        [pageSize]="hmctsContractPageSize" [maxSize]="hmctsContractMaxSize"
        [showPageNumbers]="hmctsContractShowPageNumbers" [showResultCount]="hmctsContractShowResultCount"
        (pageChange)="hmctsContractPage = $event" (pageBoundsCorrection)="correctHmctsContractPage($event)" />
      <output data-testid="hmcts-contract-page">{{ hmctsContractPage }}</output>
      <output data-testid="hmcts-contract-bounds-page">{{ hmctsContractBoundsPage }}</output>
      @if (hmctsPrimitivesMode) {
        <button type="button" (click)="toggleHmctsContractDisplays()">Toggle pagination displays</button>
      } @else {
        <button type="button" (click)="hmctsContractShowPageNumbers = !hmctsContractShowPageNumbers">
          {{ hmctsContractShowPageNumbers ? 'Hide page numbers' : 'Show page numbers' }}
        </button>
        <button type="button" (click)="hmctsContractShowResultCount = !hmctsContractShowResultCount">
          {{ hmctsContractShowResultCount ? 'Hide result count' : 'Show result count' }}
        </button>
      }
      <button type="button" (click)="showOneHmctsContractPage()">
        {{ hmctsPrimitivesMode ? 'Reduce records' : 'Show one HMCTS contract page' }}
      </button>
    </section>
  </main>`,
})
class PaginationGallery {
  readonly toolkitPaginationMode = new URL(window.location.href).searchParams.get('toolkitSource') === 'true';
  readonly hmctsContractMode = ['hmctsContract', 'hmctsWindow'].some((key) => new URL(window.location.href).searchParams.has(key));
  readonly hmctsWindowMode = new URL(window.location.href).searchParams.get('hmctsWindow') === 'true';
  readonly hmctsPrimitivesMode = new URL(window.location.href).searchParams.get('hmctsContract') === 'primitives';
  readonly items = Array.from({ length: 25 }, (_, index) => `Synthetic item ${index + 1}`);
  ccdItems = Array.from({ length: 25 }, (_, index) => `CCD item ${index + 1}`);
  hmctsContractItems = this.hmctsPrimitivesMode
    ? ['Record 1', 'Record 2', 'Record 3', 'Record 4', 'Record 5']
    : Array.from({ length: this.hmctsWindowMode ? 95 : 25 }, (_, index) => `HMCTS contract item ${index + 1}`);
  readonly singleItem = ['Single synthetic item'];
  emptyItems = ['Synthetic result'];
  ccdPage = 1;
  ccdBoundsPage = 0;
  ccdDefaultPage = 1;
  firstRecord = 1;
  moreItems = true;
  firstPage = 1;
  secondPage = 1;
  hmctsContractPage = 1;
  hmctsContractBoundsPage = 0;
  readonly hmctsContractId = 'hmcts-contract-list';
  readonly hmctsContractPageSize = this.hmctsPrimitivesMode ? 2 : 10;
  readonly hmctsContractMaxSize = this.hmctsWindowMode ? 3 : 7;
  hmctsContractShowPageNumbers = true;
  hmctsContractShowResultCount = true;
  lastEvent = 'none';
  genericPage = 1;

  record(action: 'next' | 'previous', payload: unknown): void {
    this.lastEvent = `${action}:${payload === null ? 'null' : 'unexpected'}`;
    this.firstRecord = action === 'next' ? this.firstRecord + 10 : Math.max(1, this.firstRecord - 10);
    this.genericPage = action === 'next' ? this.genericPage + 1 : Math.max(1, this.genericPage - 1);
    this.moreItems = this.firstRecord + 9 < this.items.length;
  }

  showOneCcdPage(): void {
    this.ccdItems = this.ccdItems.slice(0, 5);
  }

  correctCcdPage(page: number): void {
    this.ccdBoundsPage = page;
    this.ccdPage = page;
  }

  correctHmctsContractPage(page: number): void {
    this.hmctsContractBoundsPage = page;
    this.hmctsContractPage = page;
  }

  toggleHmctsContractDisplays(): void {
    this.hmctsContractShowPageNumbers = !this.hmctsContractShowPageNumbers;
    this.hmctsContractShowResultCount = !this.hmctsContractShowResultCount;
  }

  showOneHmctsContractPage(): void {
    this.hmctsContractItems = this.hmctsContractItems.slice(0, this.hmctsPrimitivesMode ? 2 : 5);
  }
}

export function startPaginationGallery() {
  return bootstrapApplication(PaginationGallery, {
    providers: [
      provideRouter([]),
      importProvidersFrom(RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false })),
    ],
  });
}
