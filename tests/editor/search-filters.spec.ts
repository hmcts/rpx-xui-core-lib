import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { ChangeDetectorRef, Component, NgModule } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormGroup } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { DefinitionsService } from '@hmcts/rpx-xui-core-lib/case/definitions';
import { SearchFiltersModule, SearchFiltersWrapperComponent } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { AbstractAppConfig, AuthService, HttpErrorService, HttpService, LoadingService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { JurisdictionService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import type { CaseTypeLite, Jurisdiction } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RequestOptionsBuilder, SearchService } from '@hmcts/rpx-xui-core-lib/case/search-data';
import { SearchResultComponent, SearchResultModule, SearchResultView } from '@hmcts/rpx-xui-core-lib/case/search-results';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { EffectsModule } from '@ngrx/effects';
import { Store, StoreModule } from '@ngrx/store';
import { compressToUTF16, decompressFromUTF16 } from 'lz-string';
import { provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { connectFixtureViewer } from './search-viewer-session';

const definitionsUrl = '/fixture/ccd/caseworkers/:uid/jurisdictions?access=read';
const keys = {
  form: 'search-form-group-value', jurisdiction: 'search-jurisdiction',
  caseType: 'search-caseType', metadata: 'search-metadata-fields'
};
const textType = { id: 'Text', type: 'Text' };
const fullSuiteHeavyTestTimeoutMs = 45_000;

function caseType(id: string): CaseTypeLite {
  return { id, name: id, description: '', states: [], events: [] };
}

function jurisdiction(id: string, caseTypes: CaseTypeLite[]): Jurisdiction {
  return { id, name: id, description: '', caseTypes };
}

function searchInputs() {
  return [
    { label: 'Details', order: 40, field: {
      id: 'Details',
      field_type: { id: 'Details', type: 'Complex', complex_fields: [{
        id: 'District', label: 'District', field_type: textType, display_context: 'MANDATORY', show_condition: 'Mode="expanded"'
      }] }
    } },
    { label: 'Subject name', order: 20, field: { id: 'Subject', field_type: textType, elementPath: 'Name' } },
    { label: 'Case reference', order: 10, field: { id: '[CASE_REFERENCE]', field_type: textType, metadata: true } },
    { label: 'Mode', order: 30, field: { id: 'Mode', field_type: textType } }
  ];
}

type ApplyEvent = {
  selected: { jurisdiction?: Jurisdiction; caseType?: CaseTypeLite; page?: number; formGroup?: FormGroup; metadataFields?: string[] };
  queryParams: Record<string, string>;
};

@Component({
  standalone: false,
  template: `
    <ccd-search-filters-wrapper
      [resultsHeadingId]="resultsHeadingId"
      (onApply)="applied.push($event)"
      (onReset)="reset($event)"
      (onJurisdiction)="announced.push($event)">
    </ccd-search-filters-wrapper>
    @for (table of resultTables; track table) {
      <ccd-search-result [resultView]="resultView" [paginationMetadata]="pagination"
        [jurisdiction]="resultJurisdiction" [caseType]="resultType" [page]="1"
        caseLinkUrlTemplate="/cases/case_id">
      </ccd-search-result>
    }
  `
})
class FiltersHost {
  readonly applied: ApplyEvent[] = [];
  readonly reset = vi.fn();
  readonly announced: Jurisdiction[] = [];
  resultsHeadingId?: string | null;
  resultTables: number[] = [];
  readonly pagination = { totalResultsCount: 1, totalPagesCount: 1 };
  readonly resultJurisdiction = jurisdiction('Family', []);
  readonly resultType: SearchResultComponent['caseType'] = {
    ...caseType('Civil'), jurisdiction: this.resultJurisdiction, case_fields: []
  };
  readonly resultView = Object.assign(new SearchResultView(), {
    columns: [{ case_field_id: 'Name', case_field_type: textType, label: 'Name', order: 1 }],
    results: [{ case_id: '1111222233334444', case_fields: { Name: 'Example result' } }]
  });
}

@NgModule({ imports: [SearchFiltersModule, SearchResultModule], declarations: [FiltersHost] })
class FiltersHostModule {}

async function refresh(fixture: ComponentFixture<FiltersHost>): Promise<void> {
  // The test backend and conditional timer finish outside the zoneless test's DOM notifications.
  fixture.changeDetectorRef.markForCheck();
  for (const selector of ['ccd-search-filters-wrapper', 'ccd-search-filters']) {
    fixture.debugElement.query(By.css(selector))?.injector.get(ChangeDetectorRef).markForCheck();
  }
  fixture.detectChanges();
  await fixture.whenStable();
}

function select(control: HTMLSelectElement, label: string): void {
  const option = Array.from(control.options).find(candidate => candidate.textContent.trim() === label);
  expect(option).toBeDefined();
  control.value = option.value;
  control.dispatchEvent(new Event('change', { bubbles: true }));
}

function enter(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('Case Search filters', () => {
  let fixture: ComponentFixture<FiltersHost>;
  let http: HttpTestingController;
  let saved: Record<string, string>;
  const root = () => fixture.nativeElement as HTMLElement;
  const jurisdictionControl = () => root().querySelector<HTMLSelectElement>('#s-jurisdiction')!;
  const caseTypeControl = () => root().querySelector<HTMLSelectElement>('#s-case-type')!;
  const apply = () => root().querySelector<HTMLButtonElement>('button[aria-label="Apply filter"]')!;
  const dynamic = () => root().querySelector<HTMLElement>('#dynamicFilters');
  const input = (id: string) => dynamic().querySelector<HTMLInputElement>(`input[id="${id}"]`)!;

  beforeEach(() => {
    saved = Object.fromEntries(Object.values(keys).map(key => [key, localStorage.getItem(key)]));
    Object.values(keys).forEach(key => localStorage.removeItem(key));
    TestBed.configureTestingModule({
      imports: [FiltersHostModule, StoreModule.forRoot({}), EffectsModule.forRoot([])],
      providers: [
        provideRouter([]), provideCoreMarkdown(),
        provideHttpClient(withInterceptors([(request, next) => next(request.clone({ setHeaders: { 'X-Filter-Host': 'fixture' } }))])),
        provideHttpClientTesting(), HttpService, HttpErrorService, AuthService, LoadingService, RequestOptionsBuilder,
        { provide: RpxTranslationService, useValue: { language: 'en', language$: of('en'), getTranslation$: (label: string) => of(label) } },
        { provide: AbstractAppConfig, useValue: {
          getApiUrl: () => '/fixture/ccd', getCaseDataUrl: () => '/fixture/data',
          getPaginationPageSize: () => 25, getActivityUrl: () => ''
        } }
      ]
    });
    http = TestBed.inject(HttpTestingController);
    connectFixtureViewer(TestBed.inject(Store));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Object.entries(saved).forEach(([key, value]) => {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    });
    try { http.verify(); }
    finally {
      try { TestBed.resetTestingModule(); }
      finally { vi.unstubAllGlobals(); }
    }
  });

  async function render(jurisdictions: Jurisdiction[]): Promise<void> {
    fixture = TestBed.createComponent(FiltersHost);
    fixture.detectChanges();
    const request = http.expectOne(definitionsUrl);
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.get('X-Filter-Host')).toBe('fixture');
    expect(request.request.withCredentials).toBe(true);
    request.flush(jurisdictions);
    await refresh(fixture);
  }

  function lookup(typeId: string): TestRequest {
    const request = http.expectOne(`/fixture/data/internal/case-types/${typeId}/search-inputs`);
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.get('X-Filter-Host')).toBe('fixture');
    expect(request.request.headers.get('experimental')).toBe('true');
    expect(request.request.headers.get('Accept'))
      .toBe('application/vnd.uk.gov.hmcts.ccd-data-store-api.ui-search-input-details.v2+json;charset=UTF-8');
    expect(request.request.headers.get('Content-Type')).toBe('application/json');
    expect(request.request.withCredentials).toBe(true);
    return request;
  }

  it('renders ordered CCD writers with a conditional nested control and preserves Apply and Reset', async () => {
    await render([jurisdiction('Family', [caseType('Civil')]), jurisdiction('Tribunal', [caseType('Appeal')])]);
    const wrapper = fixture.debugElement.query(By.directive(SearchFiltersWrapperComponent));
    expect(wrapper.injector.get(DefinitionsService)).toBeInstanceOf(DefinitionsService);

    expect(apply().disabled).toBe(true);
    expect(dynamic()).toBeNull();
    select(jurisdictionControl(), 'Family');
    await refresh(fixture);
    const request = lookup('Civil');
    expect(dynamic()).toBeNull();
    expect(apply().disabled).toBe(true);
    request.flush({ searchInputs: searchInputs() });
    fixture.componentInstance.resultTables = [1];
    await refresh(fixture);
    expect(wrapper.injector.get(SearchService).isDataValid('Family', 'Civil')).toBe(true);
    expect(wrapper.injector.get(JurisdictionService).getSelectedJurisdiction().getValue().currentCaseType.id).toBe('Civil');
    expect(apply().disabled).toBe(false);
    expect(Array.from(dynamic().querySelectorAll(':scope > div > ccd-field-write'), writer =>
      writer.querySelector('label, legend')?.textContent.trim()
    )).toEqual(['Case reference', 'Subject name', 'Mode', 'Details']);

    const { formGroup } = fixture.debugElement.query(By.css('ccd-search-filters')).componentInstance as { formGroup: FormGroup };
    const district = formGroup.get(['Details', 'District'])!;
    const districtInput = () => dynamic().querySelector<HTMLInputElement>('ccd-write-complex-type-field input')!;
    expect(district.disabled).toBe(true);
    expect(districtInput().type).toBe('hidden');
    enter(input('Mode'), 'expanded');
    await vi.waitFor(() => expect(district.enabled).toBe(true));
    await refresh(fixture);
    expect(districtInput().type).toBe('text');

    enter(input('[CASE_REFERENCE]'), '1111222233334444');
    enter(input('Subject.Name'), 'Example subject');
    enter(districtInput(), 'Local district');
    const filters = { '[CASE_REFERENCE]': '1111222233334444', 'Subject.Name': 'Example subject', Mode: 'expanded', Details: { District: 'Local district' } };
    expect(formGroup.value).toEqual(filters);

    fixture.componentInstance.applied.length = 0;
    input('Subject.Name').focus();
    await userEvent.keyboard('{Enter}');
    expect(fixture.componentInstance.applied).toHaveLength(1);
    const [payload] = fixture.componentInstance.applied;
    expect(payload.selected.formGroup).toBe(formGroup);
    expect(payload.selected).toMatchObject({ jurisdiction: { id: 'Family' }, caseType: { id: 'Civil' }, page: 1, metadataFields: ['[CASE_REFERENCE]'] });
    expect(payload.queryParams).toEqual({ jurisdiction: 'Family', 'case-type': 'Civil' });
    expect(document.activeElement).toBe(root().querySelector('caption h2'));
    expect(localStorage.getItem(keys.form)).toBe(JSON.stringify(filters));
    expect(JSON.parse(localStorage.getItem(keys.caseType)!)).toMatchObject({ id: 'Civil' });
    expect(JSON.parse(decompressFromUTF16(localStorage.getItem(keys.jurisdiction)!))).toMatchObject({ id: 'Family', currentCaseType: { id: 'Civil' } });
    expect(JSON.parse(localStorage.getItem(keys.metadata)!)).toEqual(['[CASE_REFERENCE]']);

    root().querySelector<HTMLButtonElement>('#reset')!.click();
    await refresh(fixture);
    expect(fixture.componentInstance.reset).toHaveBeenCalledExactlyOnceWith(undefined);
    expect(fixture.componentInstance.applied).toHaveLength(1);
    expect(Object.values(keys).map(key => localStorage.getItem(key))).toEqual([null, null, null, null]);
    expect(dynamic()).toBeNull();
    expect(apply().disabled).toBe(true);
  });

  it('restores saved preferences without reusing legacy search criteria', async () => {
    const family = jurisdiction('Family', [caseType('Civil'), caseType('Private')]);
    localStorage.setItem(keys.jurisdiction, compressToUTF16(JSON.stringify({ ...family, currentCaseType: family.caseTypes[1] })));
    localStorage.setItem(keys.caseType, JSON.stringify(family.caseTypes[1]));
    localStorage.setItem(keys.form, JSON.stringify({ 'Subject.Name': 'Persisted subject' }));
    localStorage.setItem(keys.metadata, '["[CASE_REFERENCE]"]');
    await render([family, jurisdiction('Tribunal', [caseType('Appeal')])]);
    lookup('Private').flush({ searchInputs: [searchInputs()[1]] });
    await refresh(fixture);
    expect(input('Subject.Name').value).toBe('');
    expect(localStorage.getItem(keys.form)).toBeNull();
    expect(apply().disabled).toBe(false);
    expect(fixture.componentInstance.applied[0].queryParams).toEqual({ jurisdiction: 'Family', 'case-type': 'Private' });
    expect(localStorage.getItem(keys.metadata)).toBe('["[CASE_REFERENCE]"]');
  });

  it('ignores an unavailable saved jurisdiction without deleting it and accepts a current selection', async () => {
    const saved = compressToUTF16(JSON.stringify(jurisdiction('Removed', [caseType('Old')])));
    localStorage.setItem(keys.jurisdiction, saved);
    await render([jurisdiction('Family', [caseType('Civil')]), jurisdiction('Tribunal', [caseType('Appeal')])]);
    expect(apply().disabled).toBe(true);
    expect(fixture.componentInstance.applied[0].queryParams).toEqual({});
    expect(localStorage.getItem(keys.jurisdiction)).toBe(saved);
    http.expectNone(request => request.url.includes('search-inputs'));

    select(jurisdictionControl(), 'Family');
    await refresh(fixture);
    lookup('Civil').flush({ searchInputs: [searchInputs()[1]] });
    await refresh(fixture);
    expect(apply().disabled).toBe(false);
    expect(input('Subject.Name')).toBeInstanceOf(HTMLInputElement);
    expect(localStorage.getItem(keys.jurisdiction)).toBe(saved);
  });

  it('uses the sole current jurisdiction when its saved jurisdiction is unavailable', async () => {
    const saved = compressToUTF16(JSON.stringify(jurisdiction('Removed', [caseType('Old')])));
    localStorage.setItem(keys.jurisdiction, saved);
    await render([jurisdiction('Family', [caseType('Civil')])]);
    lookup('Civil').flush({ searchInputs: [searchInputs()[1]] });
    await refresh(fixture);
    expect(fixture.componentInstance.applied[0].queryParams).toEqual({ jurisdiction: 'Family', 'case-type': 'Civil' });
    expect(apply().disabled).toBe(false);
    expect(localStorage.getItem(keys.jurisdiction)).toBe(saved);
  });

  it('keeps an empty jurisdiction list usable when a saved jurisdiction is unavailable', async () => {
    const saved = compressToUTF16(JSON.stringify(jurisdiction('Removed', [caseType('Old')])));
    localStorage.setItem(keys.jurisdiction, saved);
    await render([]);
    expect(apply().disabled).toBe(true);
    expect(fixture.componentInstance.applied[0].queryParams).toEqual({});
    expect(localStorage.getItem(keys.jurisdiction)).toBe(saved);
    http.expectNone(request => request.url.includes('search-inputs'));
  });

  it('forwards a user jurisdiction selection through the public wrapper output', async () => {
    await render([jurisdiction('Family', [caseType('Civil')]), jurisdiction('Tribunal', [caseType('Appeal')])]);
    expect(fixture.componentInstance.announced).toEqual([]);
    select(jurisdictionControl(), 'Family');
    await refresh(fixture);
    lookup('Civil').flush({ searchInputs: [searchInputs()[1]] });
    await refresh(fixture);
    expect(fixture.componentInstance.announced).toHaveLength(1);
    expect(fixture.componentInstance.announced[0]).toBe(
      fixture.debugElement.query(By.css('ccd-search-filters')).componentInstance.selected.jurisdiction
    );
  });

  it('recovers from malformed compressed jurisdiction storage', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    localStorage.setItem(keys.jurisdiction, compressToUTF16('{'));
    await render([jurisdiction('Family', [caseType('Civil')]), jurisdiction('Tribunal', [caseType('Appeal')])]);
    expect(error).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      message: 'Failed to retrieve jurisdiction from local storage.'
    }));
    expect(localStorage.getItem(keys.jurisdiction)).toBeNull();
    expect(apply().disabled).toBe(true);

    select(jurisdictionControl(), 'Family');
    await refresh(fixture);
    lookup('Civil').flush({ searchInputs: [searchInputs()[1]] });
    await refresh(fixture);
    expect(input('Subject.Name')).toBeInstanceOf(HTMLInputElement);
    expect(apply().disabled).toBe(false);
  });

  it('discards malformed legacy criteria before loading definition defaults', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    localStorage.setItem(keys.form, '{');
    await render([jurisdiction('Family', [caseType('Civil')])]);
    const removedBeforeMetadata = localStorage.getItem(keys.form) === null;
    const definition = searchInputs()[1];
    lookup('Civil').flush({ searchInputs: [{ ...definition, field: { ...definition.field, value: 'Definition subject' } }] });
    await refresh(fixture);

    expect(removedBeforeMetadata).toBe(true);
    expect(localStorage.getItem(keys.form)).toBeNull();
    expect(error).not.toHaveBeenCalled();
    expect(input('Subject.Name').value).toBe('Definition subject');
  });

  it('ignores malformed saved case type and uses the first available type', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    localStorage.setItem(keys.caseType, '{');
    await render([jurisdiction('Family', [caseType('Civil'), caseType('Private')])]);
    lookup('Civil').flush({ searchInputs: [searchInputs()[1]] });
    await refresh(fixture);

    expect(localStorage.getItem(keys.caseType)).toBeNull();
    expect(error).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      message: 'Failed to retrieve search filter from local storage.'
    }));
    expect(fixture.componentInstance.applied[0].selected.caseType?.id).toBe('Civil');
    expect(input('Subject.Name')).toBeInstanceOf(HTMLInputElement);
  });

  it('persists current criteria for the Webapp search consumer and clears them on Reset', async () => {
    await render([jurisdiction('Family', [caseType('Civil')])]);
    lookup('Civil').flush({ searchInputs: [searchInputs()[1]] });
    await refresh(fixture);

    enter(input('Subject.Name'), 'Current subject');
    apply().click();
    expect(JSON.parse(localStorage.getItem(keys.form)!)).toEqual({ 'Subject.Name': 'Current subject' });

    root().querySelector<HTMLButtonElement>('#reset')!.click();
    lookup('Civil').flush({ searchInputs: [searchInputs()[1]] });
    await refresh(fixture);
    expect(localStorage.getItem(keys.form)).toBeNull();
  });

  it('does not reuse legacy criteria written after initialization', async () => {
    await render([jurisdiction('Family', [caseType('Civil')])]);
    localStorage.setItem(keys.form, JSON.stringify({ 'Subject.Name': 'Later legacy subject' }));
    lookup('Civil').flush({ searchInputs: [searchInputs()[1]] });
    await refresh(fixture);

    expect(input('Subject.Name').value).toBe('');
    fixture.componentInstance.applied.length = 0;
    enter(input('Subject.Name'), 'Current subject');
    apply().click();
    expect(fixture.componentInstance.applied[0].selected.formGroup.value).toEqual({ 'Subject.Name': 'Current subject' });
  });

  it.each([
    { kind: 'object', stored: '{"Subject.Name":"Legacy subject"}' },
    { kind: 'array', stored: '[]' },
    { kind: 'malformed', stored: '{' }
  ])('removes $kind legacy criteria when no jurisdictions are available', async ({ stored }) => {
    localStorage.setItem(keys.form, stored);
    const casePreference = JSON.stringify(caseType('Private'));
    localStorage.setItem(keys.caseType, casePreference);
    localStorage.setItem(keys.metadata, '["[CASE_REFERENCE]"]');
    await render([]);

    expect(localStorage.getItem(keys.form)).toBeNull();
    expect(localStorage.getItem(keys.caseType)).toBe(casePreference);
    expect(localStorage.getItem(keys.metadata)).toBe('["[CASE_REFERENCE]"]');
    expect(apply().disabled).toBe(true);
    expect(fixture.componentInstance.applied[0].queryParams).toEqual({});
    http.expectNone(request => request.url.includes('search-inputs'));
  });

  it('keeps filtering usable when removing legacy criteria is denied', async () => {
    const stored = JSON.stringify({ 'Subject.Name': 'Legacy subject' });
    localStorage.setItem(keys.form, stored);
    const remove = Storage.prototype.removeItem;
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(function(this: Storage, key: string) {
      if (key === keys.form) throw new DOMException('Blocked', 'SecurityError');
      remove.call(this, key);
    });
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await render([jurisdiction('Family', [caseType('Civil')])]);
    lookup('Civil').flush({ searchInputs: [searchInputs()[1]] });
    await refresh(fixture);

    expect(input('Subject.Name').value).toBe('');
    expect(warning).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      level: 'warn', message: 'Legacy search criteria could not be removed from local storage.'
    }));
    expect(localStorage.getItem(keys.form)).toBe(stored);
    fixture.componentInstance.applied.length = 0;
    enter(input('Subject.Name'), 'Current subject');
    apply().click();
    expect(fixture.componentInstance.applied[0].selected.formGroup.value).toEqual({ 'Subject.Name': 'Current subject' });
    expect(JSON.parse(localStorage.getItem(keys.form)!)).toEqual({ 'Subject.Name': 'Current subject' });
  });

  it('keeps Apply disabled when search input metadata fails and accepts a later selection', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    await render([jurisdiction('Family', [caseType('Civil'), caseType('Private')])]);
    lookup('Civil').flush({ status: 503, message: 'Search metadata unavailable' }, { status: 503, statusText: 'Service Unavailable', headers: { 'Content-Type': 'application/json' } });
    await refresh(fixture);
    expect(error).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      message: 'Search input fields request will be discarded.',
      context: expect.objectContaining({ error: expect.objectContaining({ status: 503 }) })
    }));
    expect(dynamic()).toBeNull();
    expect(apply().disabled).toBe(true);
    fixture.componentInstance.applied.length = 0;
    apply().click();
    expect(fixture.componentInstance.applied).toEqual([]);

    select(caseTypeControl(), 'Private');
    await refresh(fixture);
    lookup('Private').flush({ searchInputs: [searchInputs()[1]] });
    await refresh(fixture);
    expect(input('Subject.Name')).toBeInstanceOf(HTMLInputElement);
    expect(apply().disabled).toBe(false);
  });

  it('applies fixed-list and multi-select values from CCD search metadata', async () => {
    await render([jurisdiction('Family', [caseType('Civil')])]);
    lookup('Civil').flush({ searchInputs: [
      { label: 'DFJ Area', order: 1, field: {
        id: 'DfjArea', elementPath: null, metadata: false,
        field_type: { id: 'FixedList-dfj-area', type: 'FixedList', fixed_list_items: [
          { code: 'North', label: 'North', order: 1 }, { code: 'South', label: 'South', order: 2 }
        ] }
      } },
      { label: 'Local authority', order: 2, field: {
        id: 'LocalAuthority', elementPath: null, metadata: false,
        field_type: { id: 'MultiSelectList-local-authority', type: 'MultiSelectList', fixed_list_items: [
          { code: 'Authority 1', label: 'Authority 1', order: 1 }, { code: 'Authority 2', label: 'Authority 2', order: 2 }
        ] }
      } }
    ] });
    await refresh(fixture);

    const list = dynamic().querySelector<HTMLSelectElement>('ccd-write-fixed-list-field select')!;
    const checkboxes = dynamic().querySelectorAll<HTMLInputElement>('ccd-write-multi-select-list-field input[type=checkbox]');
    expect(checkboxes).toHaveLength(2);
    select(list, 'North');
    checkboxes[0].click();
    checkboxes[1].click();
    checkboxes[0].click();

    fixture.componentInstance.applied.length = 0;
    apply().click();
    expect(fixture.componentInstance.applied).toHaveLength(1);
    const [payload] = fixture.componentInstance.applied;
    const values = { DfjArea: 'North', LocalAuthority: ['Authority 2'] };
    expect(payload.selected.formGroup.value).toEqual(values);
    expect(payload.selected.metadataFields).toEqual([]);
    expect(localStorage.getItem(keys.form)).toBe(JSON.stringify(values));
  });

  it('applies an edited text collection through the expanded search writer', async () => {
    await render([jurisdiction('Family', [caseType('Civil')])]);
    lookup('Civil').flush({ searchInputs: [{ label: 'Alias', order: 1, field: {
      id: 'Aliases',
      field_type: { id: 'Collection', type: 'Collection', collection_field_type: textType },
      value: [{ id: 'alias-1', value: 'Original alias' }]
    } }] });
    await refresh(fixture);

    const item = dynamic().querySelector<HTMLInputElement>('ccd-write-collection-field ccd-write-text-field input')!;
    expect(item.value).toBe('Original alias');
    enter(item, 'Updated alias');
    fixture.componentInstance.applied.length = 0;
    apply().click();
    expect(fixture.componentInstance.applied).toHaveLength(1);
    const values = { Aliases: [{ id: 'alias-1', value: 'Updated alias' }] };
    expect(fixture.componentInstance.applied[0].selected.formGroup.value).toEqual(values);
    expect(JSON.parse(localStorage.getItem(keys.form)!)).toEqual(values);
  });

  it('emits one search for native Apply button Enter and Space when the results heading is missing', async () => {
    await render([jurisdiction('Family', [caseType('Civil')])]);
    lookup('Civil').flush({ searchInputs: [searchInputs()[1]] });
    fixture.componentInstance.resultsHeadingId = 'missing-results-heading';
    await refresh(fixture);
    for (const key of ['{Enter}', ' ']) {
      fixture.componentInstance.applied.length = 0;
      apply().focus();
      await userEvent.keyboard(key);
      expect(fixture.componentInstance.applied, key).toHaveLength(1);
    }
  });

  it('focuses only the explicitly chosen Core results heading on keyboard Apply', async () => {
    await render([jurisdiction('Family', [caseType('Civil')])]);
    lookup('Civil').flush({ searchInputs: [searchInputs()[1]] });
    fixture.componentInstance.resultTables = [1, 2];
    await refresh(fixture);

    const tables = fixture.debugElement.queryAll(By.directive(SearchResultComponent));
    expect(tables).toHaveLength(2);
    const [sibling, chosen] = tables.map(table => table.nativeElement.querySelector('caption h2') as HTMLHeadingElement);
    expect(sibling.id).not.toBe(chosen.id);
    const intendedId = (tables[1].componentInstance as SearchResultComponent).headingId;
    expect(chosen.id).toBe(intendedId);
    const siblingFocus = vi.spyOn(sibling, 'focus');
    expect(root().querySelector('#search-result-heading__text')).toBeNull();

    fixture.componentInstance.resultsHeadingId = intendedId;
    await refresh(fixture);
    input('Subject.Name').focus();
    await userEvent.keyboard('{Enter}');
    expect(document.activeElement).toBe(chosen);

    for (const unavailable of ['missing-results-heading', '']) {
      fixture.componentInstance.resultsHeadingId = unavailable;
      await refresh(fixture);
      const text = input('Subject.Name');
      text.focus();
      await userEvent.keyboard('{Enter}');
      expect(document.activeElement).toBe(text);
    }
    fixture.componentInstance.resultsHeadingId = null;
    await refresh(fixture);
    input('Subject.Name').focus();
    await userEvent.keyboard('{Enter}');
    expect(document.activeElement).toBe(sibling);
    expect(document.activeElement).not.toBe(chosen);
    expect(siblingFocus).toHaveBeenCalledOnce();
  }, fullSuiteHeavyTestTimeoutMs);
});
