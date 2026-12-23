import { HttpHeaders, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ChangeDetectorRef, Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import {
  CreateCaseFiltersComponent, CreateCaseFiltersModule, CreateCaseFiltersSelection
} from '@hmcts/rpx-xui-core-lib/case/create-case-filters';
import { DefinitionsModule, DefinitionsService } from '@hmcts/rpx-xui-core-lib/case/definitions';
import {
  AbstractAppConfig, AuthService, HttpErrorService, HttpService, LoadingService, OrderService
} from '@hmcts/rpx-xui-core-lib/case/notifier';
import { JurisdictionService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import type { CaseEvent, CaseTypeLite, Jurisdiction } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { firstValueFrom, of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CreateCaseFiltersComponent as LegacyCreateCaseFiltersComponent,
  CreateCaseFiltersModule as LegacyCreateCaseFiltersModule,
  CreateCaseFiltersSelection as LegacyCreateCaseFiltersSelection
} from '../../projects/core-lib/case/editor-source/lib/shared/components/create-case-filters';
import {
  DefinitionsModule as LegacyDefinitionsModule, DefinitionsService as LegacyDefinitionsService
} from '../../projects/core-lib/case/editor-source/lib/shared/services/definitions';

const CREATE_ROLE = 'fixture-caseworker-create';
const USER_DETAILS_KEY = 'userDetails';
const API = '/test-definition-api';

function event(id: string, overrides: Partial<CaseEvent> = {}): CaseEvent {
  return {
    id, name: id, pre_states: [], post_state: 'Created', case_fields: [], description: '',
    acls: [{ role: CREATE_ROLE, create: true, read: false, update: false, delete: false }],
    ...overrides
  };
}

function type(id: string, events: CaseEvent[]): CaseTypeLite {
  return { id, name: id, events, states: [], description: '' };
}

function jurisdiction(id: string, caseTypes: CaseTypeLite[]): Jurisdiction {
  return { id, name: id, caseTypes, description: '' };
}

@Component({
  imports: [CreateCaseFiltersModule],
  template: `
    <ccd-create-case-filters [isDisabled]="disabled" startButtonText="Start a fixture case"
      (selectionChanged)="changes.push($event)" (selectionSubmitted)="submissions.push($event)">
    </ccd-create-case-filters>
  `
})
class IntakeHost {
  disabled = false;
  changes: unknown[] = [];
  submissions: CreateCaseFiltersSelection[] = [];
}

function renderIntake(): ComponentFixture<IntakeHost> {
  const fixture = TestBed.createComponent(IntakeHost);
  refresh(fixture);
  return fixture;
}

function refresh(fixture: ComponentFixture<IntakeHost>): void {
  fixture.changeDetectorRef.markForCheck();
  fixture.debugElement.query(By.directive(CreateCaseFiltersComponent))?.injector.get(ChangeDetectorRef).markForCheck();
  fixture.detectChanges();
}

function controls(fixture: ComponentFixture<IntakeHost>) {
  const container = fixture.nativeElement as HTMLElement;
  return {
    jurisdiction: container.querySelector<HTMLSelectElement>('#cc-jurisdiction')!,
    type: container.querySelector<HTMLSelectElement>('#cc-case-type')!,
    event: container.querySelector<HTMLSelectElement>('#cc-event')!,
    start: container.querySelector<HTMLButtonElement>('button[type=submit]')!
  };
}

function select(fixture: ComponentFixture<IntakeHost>, control: HTMLSelectElement, value: string): void {
  control.value = value;
  control.dispatchEvent(new Event('change', { bubbles: true }));
  refresh(fixture);
}

describe('Case filter intake', () => {
  let previousUserDetails: string | null;
  let http: HttpTestingController;

  beforeEach(() => {
    previousUserDetails = sessionStorage.getItem(USER_DETAILS_KEY);
    sessionStorage.setItem(USER_DETAILS_KEY, JSON.stringify({ roles: [CREATE_ROLE] }));
    TestBed.configureTestingModule({
      imports: [IntakeHost],
      providers: [
        provideHttpClient(withInterceptors([(request, next) => next(request.clone({ setHeaders: { 'X-Definition-Host': 'fixture' } }))])),
        provideHttpClientTesting(), HttpService, HttpErrorService, AuthService, LoadingService, OrderService, JurisdictionService,
        { provide: AbstractAppConfig, useValue: { getApiUrl: () => API } },
        { provide: RpxTranslationService, useValue: { getTranslation$: (label: string) => of(label) } }
      ]
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    if (previousUserDetails === null) {
      sessionStorage.removeItem(USER_DETAILS_KEY);
    } else {
      sessionStorage.setItem(USER_DETAILS_KEY, previousUserDetails);
    }
    try {
      http.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  it('reuses the original declaration, definition token and host jurisdiction instance', () => {
    expect(LegacyDefinitionsService).toBe(DefinitionsService);
    expect(LegacyDefinitionsModule).toBe(DefinitionsModule);
    expect(LegacyCreateCaseFiltersModule).toBe(CreateCaseFiltersModule);
    expect(LegacyCreateCaseFiltersComponent).toBe(CreateCaseFiltersComponent);
    expect(LegacyCreateCaseFiltersSelection).toBe(CreateCaseFiltersSelection);

    const fixture = renderIntake();
    const intake = fixture.debugElement.query(By.directive(CreateCaseFiltersComponent));
    http.expectOne(`${API}/caseworkers/:uid/jurisdictions?access=create`).flush([]);
    expect(intake.injector.get(DefinitionsService)).toBe(fixture.debugElement.injector.get(DefinitionsService));
    expect(intake.injector.get(JurisdictionService)).toBe(TestBed.inject(JurisdictionService));
  });

  it('uses the host HTTP chain for both read-access jurisdictions and the requested case types', async () => {
    const definitions = TestBed.inject(DefinitionsService);
    const open = type('Open', []);
    const family = jurisdiction('Family', [open]);

    const jurisdictions = firstValueFrom(definitions.getJurisdictions('read'));
    const read = http.expectOne(`${API}/caseworkers/:uid/jurisdictions?access=read`);
    expect(read.request.method).toBe('GET');
    expect(read.request.withCredentials).toBe(true);
    expect(read.request.headers.get('X-Definition-Host')).toBe('fixture');
    read.flush([family]);
    await expect(jurisdictions).resolves.toEqual([family]);

    const caseTypes = firstValueFrom(definitions.getCaseTypes('Family', 'create'));
    const create = http.expectOne(`${API}/caseworkers/:uid/jurisdictions/Family/case-types?access=create`);
    expect(create.request.method).toBe('GET');
    expect(create.request.headers.get('X-Definition-Host')).toBe('fixture');
    create.flush([open]);
    await expect(caseTypes).resolves.toEqual([open]);
  });

  it('posts the judicial-user name and service code through the host HTTP chain', async () => {
    const service = TestBed.inject(JurisdictionService);
    const response = [{ personalCode: 'JU-101', fullName: 'Synthetic Judge' }];
    const users = firstValueFrom(service.searchJudicialUsers('Example', 'TEST-SERVICE'));

    const request = http.expectOne('api/prd/judicial/getJudicialUsersSearch');
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('X-Definition-Host')).toBe('fixture');
    expect(request.request.body).toEqual({ searchString: 'Example', serviceCode: 'TEST-SERVICE' });
    request.flush(response);
    await expect(users).resolves.toEqual(response);
  });

  it('posts judicial-user personal codes in source order through the host HTTP chain', async () => {
    const service = TestBed.inject(JurisdictionService);
    const codes = ['JU-102', 'JU-101'];
    const response = [{ personalCode: 'JU-102' }, { personalCode: 'JU-101' }];
    const users = firstValueFrom(service.searchJudicialUsersByPersonalCodes(codes));

    const request = http.expectOne('api/prd/judicial/searchJudicialUserByPersonalCodes');
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('X-Definition-Host')).toBe('fixture');
    expect(request.request.body).toEqual({ personal_code: codes });
    request.flush(response);
    await expect(users).resolves.toEqual(response);
  });

  it('propagates a definition transport error through the host HTTP handler', async () => {
    const fixture = renderIntake();
    const intake = fixture.debugElement.query(By.directive(CreateCaseFiltersComponent));
    const definitions = intake.injector.get(DefinitionsService);
    http.expectOne(`${API}/caseworkers/:uid/jurisdictions?access=create`).flush([]);

    const loading = TestBed.inject(LoadingService);
    loading.addSharedSpinner(loading.register());
    expect(await firstValueFrom(loading.isLoading)).toBe(true);

    const result = firstValueFrom(definitions.getCaseTypes('Family', 'create'));
    const request = http.expectOne(`${API}/caseworkers/:uid/jurisdictions/Family/case-types?access=create`);
    expect(request.request.headers.get('X-Definition-Host')).toBe('fixture');
    request.flush({ status: 503, message: 'Definition provider unavailable', path: '/definitions' }, {
      status: 503,
      statusText: 'Service Unavailable',
      headers: new HttpHeaders({ 'Content-Type': 'application/json' })
    });

    await expect(result).rejects.toMatchObject({
      status: 503, message: 'Definition provider unavailable', path: '/definitions'
    });
    expect(loading.hasSharedSpinner()).toBe(false);
    expect(await firstValueFrom(loading.isLoading)).toBe(false);
  });

  it('filters to eligible events, sorts them and resets dependent choices on upstream changes', async () => {
    const fixture = renderIntake();
    const intake = fixture.debugElement.query(By.directive(CreateCaseFiltersComponent))
      .componentInstance as CreateCaseFiltersComponent;
    const fields = controls(fixture);
    expect(fields.start.disabled).toBe(true);
    expect(fields.start.textContent?.trim()).toBe('Start a fixture case');
    expect(fields.type.disabled).toBe(true);
    expect(fields.event.disabled).toBe(true);
    fields.start.click();
    expect(fixture.componentInstance.submissions).toEqual([]);

    const allowed = event('Unordered');
    const allowedLater = event('Later', { order: 4 });
    const allowedFirst = event('First', { order: 0 });
    const laterStateOnly = event('Requires existing case', { pre_states: ['Open'] });
    const denied = event('Denied', { acls: [{ ...allowed.acls![0], create: false }] });
    const anotherRole = event('Different role', { acls: [{ ...allowed.acls![0], role: `${CREATE_ROLE}-other` }] });
    const open = type('Open', [allowed, laterStateOnly, allowedLater, denied, anotherRole, allowedFirst]);
    const closed = type('Other', [denied, laterStateOnly]);
    const family = jurisdiction('Family', [open, closed]);
    const tribunal = jurisdiction('Tribunal', [type('Appeal', [event('Start appeal')])]);
    const request = http.expectOne(`${API}/caseworkers/:uid/jurisdictions?access=create`);
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.get('X-Definition-Host')).toBe('fixture');
    request.flush([family, tribunal]);
    // Multiple jurisdictions set the options without a FormControl change to notify the zoneless fixture.
    refresh(fixture);

    select(fixture, fields.jurisdiction, 'Family');
    expect(fields.jurisdiction.selectedIndex).toBe(1);
    expect(fields.jurisdiction.value).toBe(family.id);
    expect(intake.selected.jurisdiction).toBe(family);
    expect(fields.type.disabled).toBe(false);
    expect(fields.event.disabled).toBe(true);
    expect(fields.start.disabled).toBe(true);
    const sort = vi.spyOn(TestBed.inject(OrderService), 'sort');
    select(fixture, fields.type, 'Open');
    expect(sort).toHaveBeenCalledExactlyOnceWith([allowed, allowedLater, allowedFirst]);
    expect(intake.selectedCaseTypeEvents).toBe(sort.mock.results[0].value);
    sort.mockRestore();
    expect(Array.from(fields.event.options, option => option.value)).toEqual(['', 'First', 'Later', 'Unordered']);
    select(fixture, fields.event, 'Later');
    expect(fields.start.disabled).toBe(false);
    await vi.waitFor(() => expect(fixture.componentInstance.changes.length).toBeGreaterThan(0));
    expect(fixture.componentInstance.changes.every(value => value === undefined)).toBe(true);
    expect(fixture.componentInstance.submissions).toEqual([]);

    select(fixture, fields.type, 'Other');
    expect(Array.from(fields.event.options, option => option.value)).toEqual(['']);
    expect(fields.event.value).toBe('');
    expect(fields.start.disabled).toBe(true);
    fields.start.click();
    expect(fixture.componentInstance.submissions).toEqual([]);

    select(fixture, fields.jurisdiction, '');
    expect(fields.type.disabled).toBe(true);
    expect(fields.event.disabled).toBe(true);
    expect(fields.event.value).toBe('');
    expect(fields.start.disabled).toBe(true);

    select(fixture, fields.jurisdiction, 'Tribunal');
    expect(fields.type.value).toBe('Appeal');
    expect(fields.event.value).toBe('Start appeal');
    expect(fields.start.disabled).toBe(false);
  });

  it.each([
    ['missing', null],
    ['malformed', '{"roles":']
  ])('keeps Start disabled when user details are %s', (_state, userDetails) => {
    if (userDetails === null) {
      sessionStorage.removeItem(USER_DETAILS_KEY);
    } else {
      sessionStorage.setItem(USER_DETAILS_KEY, userDetails);
    }
    const fixture = renderIntake();
    const fields = controls(fixture);
    const createType = type('Application', [event('Create')]);
    http.expectOne(`${API}/caseworkers/:uid/jurisdictions?access=create`).flush([jurisdiction('Family', [createType])]);
    refresh(fixture);

    expect([fields.jurisdiction.value, fields.type.value]).toEqual(['Family', 'Application']);
    expect(Array.from(fields.event.options, option => option.value)).toEqual(['']);
    expect(fields.start.disabled).toBe(true);
    fields.start.click();
    expect(fixture.componentInstance.submissions).toEqual([]);
    expect(TestBed.inject(JurisdictionService).getSelectedJurisdiction().getValue()).toBeNull();
  });

  it.each([
    ['string roles', JSON.stringify({ roles: CREATE_ROLE }), false],
    ['object roles', JSON.stringify({ roles: {} }), false],
    ['null roles', JSON.stringify({ roles: null }), false],
    ['missing roles', JSON.stringify({}), false],
    ['null profile', JSON.stringify(null), false],
    ['array profile', JSON.stringify([]), false],
    ['string profile', JSON.stringify('not-an-object'), false],
    ['non-string role entries', JSON.stringify({ roles: [null, 42, {}] }), false],
    ['mixed non-string and valid role entries', JSON.stringify({ roles: [null, 42, CREATE_ROLE] }), true]
  ])('handles %s in stored user details without throwing or changing ACL results', async (_shape, userDetails, canCreate) => {
    sessionStorage.setItem(USER_DETAILS_KEY, userDetails as string);
    const fixture = renderIntake();
    const fields = controls(fixture);
    const createType = type('Application', [event('Create')]);
    const runtimeErrors: unknown[] = [];
    const recordRuntimeError = (event: ErrorEvent) => {
      runtimeErrors.push(event.error);
      event.preventDefault();
    };
    window.addEventListener('error', recordRuntimeError);

    try {
      http.expectOne(`${API}/caseworkers/:uid/jurisdictions?access=create`).flush([jurisdiction('Family', [createType])]);
      refresh(fixture);
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(runtimeErrors).toEqual([]);
      expect([fields.jurisdiction.value, fields.type.value]).toEqual(['Family', 'Application']);
      expect(Array.from(fields.event.options, option => option.value)).toEqual(canCreate ? ['', 'Create'] : ['']);
      expect(fields.start.disabled).toBe(!canCreate);
      fields.start.click();
      expect(fixture.componentInstance.submissions).toEqual(canCreate
        ? [{ jurisdictionId: 'Family', caseTypeId: 'Application', eventId: 'Create' }]
        : []);
      expect(TestBed.inject(JurisdictionService).getSelectedJurisdiction().getValue()?.id ?? null)
        .toBe(canCreate ? 'Family' : null);
    } finally {
      window.removeEventListener('error', recordRuntimeError);
      fixture.destroy();
    }
  });

  it('does not grant an empty-string session role when the definition ACL is also empty', () => {
    sessionStorage.setItem(USER_DETAILS_KEY, JSON.stringify({ roles: [''] }));
    const fixture = renderIntake();
    const fields = controls(fixture);
    const blankRole = event('Blank role', {
      acls: [{ role: '', create: true, read: false, update: false, delete: false }]
    });
    http.expectOne(`${API}/caseworkers/:uid/jurisdictions?access=create`)
      .flush([jurisdiction('Family', [type('Application', [blankRole])])]);
    refresh(fixture);

    expect(fields.event.options).toHaveLength(1);
    expect(fields.start.disabled).toBe(true);
    fields.start.click();
    expect(fixture.componentInstance.submissions).toEqual([]);
  });

  it('auto-selects a single eligible path and announces it before the exact Start output', () => {
    const fixture = renderIntake();
    const fields = controls(fixture);
    const createType = type('Application', [event('Create')]);
    http.expectOne(`${API}/caseworkers/:uid/jurisdictions?access=create`).flush([jurisdiction('Family', [createType])]);
    refresh(fixture);
    expect([fields.jurisdiction.value, fields.type.value, fields.event.value]).toEqual(['Family', 'Application', 'Create']);
    expect(fields.start.disabled).toBe(false);

    const state = TestBed.inject(JurisdictionService);
    const announce = vi.fn(() => expect(fixture.componentInstance.submissions).toEqual([]));
    const subscription = state.selectedJurisdiction.subscribe(announce);
    fixture.componentInstance.disabled = true;
    refresh(fixture);
    expect(fields.start.disabled).toBe(true);
    fields.start.click();
    expect(fixture.componentInstance.submissions).toEqual([]);
    expect(announce).not.toHaveBeenCalled();

    fixture.componentInstance.disabled = false;
    refresh(fixture);
    fields.start.click();
    expect(fixture.componentInstance.submissions).toEqual([
      { jurisdictionId: 'Family', caseTypeId: 'Application', eventId: 'Create' }
    ]);
    const selected = state.getSelectedJurisdiction().getValue();
    expect(selected.currentCaseType).toBe(selected.caseTypes[0]);
    expect(announce).toHaveBeenCalledExactlyOnceWith(selected);
    subscription.unsubscribe();
  });

  it('auto-selects the only jurisdiction without choosing among its multiple case types', () => {
    const fixture = renderIntake();
    const fields = controls(fixture);
    const family = jurisdiction('Family', [
      type('Application', [event('Create application')]),
      type('Appeal', [event('Create appeal')])
    ]);

    http.expectOne(`${API}/caseworkers/:uid/jurisdictions?access=create`).flush([family]);
    refresh(fixture);

    expect(fields.jurisdiction.value).toBe('Family');
    expect(fields.type.value).toBe('');
    expect(fields.type.disabled).toBe(false);
    expect(Array.from(fields.event.options, option => option.value)).toEqual(['']);
    expect(fields.event.disabled).toBe(true);
    expect(fields.start.disabled).toBe(true);
    fields.start.click();
    expect(fixture.componentInstance.submissions).toEqual([]);
  });

  it('auto-selects a case type only after jurisdiction is chosen from multiple jurisdictions', async () => {
    const fixture = renderIntake();
    const fields = controls(fixture);
    const family = jurisdiction('Family', [type('Application', [event('Create one'), event('Create two')])]);
    const tribunal = jurisdiction('Tribunal', [type('Appeal', [event('Create appeal'), event('Create review')])]);

    http.expectOne(`${API}/caseworkers/:uid/jurisdictions?access=create`).flush([family, tribunal]);
    refresh(fixture);
    expect(fields.jurisdiction.value).toBe('');
    expect(fields.type.value).toBe('');
    expect(fields.type.disabled).toBe(true);

    const previousChanges = fixture.componentInstance.changes.length;
    select(fixture, fields.jurisdiction, 'Family');
    await vi.waitFor(() => expect(fixture.componentInstance.changes.length).toBeGreaterThan(previousChanges));
    expect(fixture.componentInstance.changes.slice(previousChanges).every(value => value === undefined)).toBe(true);

    expect(fields.type.value).toBe('Application');
    expect(fields.type.disabled).toBe(false);
    expect(fields.event.value).toBe('');
    expect(fields.event.disabled).toBe(false);
    expect(Array.from(fields.event.options, option => option.value)).toEqual(['', 'Create one', 'Create two']);
    expect(fields.start.disabled).toBe(true);
  });

  it('keeps a placeholder-only event selector and Start disabled when no create ACL matches the user', () => {
    const fixture = renderIntake();
    const fields = controls(fixture);
    const forbidden = event('Forbidden', {
      acls: [{ role: `${CREATE_ROLE}-other`, create: true, read: false, update: false, delete: false }]
    });
    const denied = event('Denied', {
      acls: [{ role: CREATE_ROLE, create: false, read: false, update: false, delete: false }]
    });
    const family = jurisdiction('Family', [type('Application', [forbidden, denied])]);

    http.expectOne(`${API}/caseworkers/:uid/jurisdictions?access=create`).flush([family]);
    refresh(fixture);

    expect(fields.jurisdiction.value).toBe('Family');
    expect(fields.type.value).toBe('Application');
    expect(Array.from(fields.event.options, option => option.value)).toEqual(['']);
    expect(fields.event.value).toBe('');
    expect(fields.start.disabled).toBe(true);
    fields.start.click();
    expect(fixture.componentInstance.submissions).toEqual([]);
    expect(TestBed.inject(JurisdictionService).getSelectedJurisdiction().getValue()).toBeNull();
  });

  it('shows only create events for the eligible role and submits the selected permitted event', async () => {
    const fixture = renderIntake();
    const fields = controls(fixture);
    const permittedFirst = event('Permitted first', { order: 1 });
    const permittedSecond = event('Permitted second', { order: 2 });
    const denied = event('Denied', { acls: [{ ...permittedFirst.acls![0], create: false }] });
    const anotherRole = event('Other role', {
      acls: [{ ...permittedFirst.acls![0], role: `${CREATE_ROLE}-other` }]
    });
    const family = jurisdiction('Family', [type('Application', [denied, anotherRole, permittedFirst, permittedSecond])]);

    http.expectOne(`${API}/caseworkers/:uid/jurisdictions?access=create`).flush([family]);
    refresh(fixture);

    expect(fields.jurisdiction.value).toBe('Family');
    expect(fields.type.value).toBe('Application');
    expect(Array.from(fields.event.options, option => option.value)).toEqual(['', 'Permitted first', 'Permitted second']);
    expect(fields.start.disabled).toBe(true);

    await vi.waitFor(() => expect(fixture.componentInstance.changes.length).toBeGreaterThan(0));
    const previousChanges = fixture.componentInstance.changes.length;
    select(fixture, fields.event, 'Permitted second');
    await vi.waitFor(() => expect(fixture.componentInstance.changes.length).toBeGreaterThan(previousChanges));
    expect(fixture.componentInstance.changes.slice(previousChanges).every(value => value === undefined)).toBe(true);
    expect(fields.start.disabled).toBe(false);
    fields.start.click();
    expect(fixture.componentInstance.submissions).toEqual([
      { jurisdictionId: 'Family', caseTypeId: 'Application', eventId: 'Permitted second' }
    ]);
  });
});
