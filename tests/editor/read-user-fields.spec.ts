import { CommonModule } from '@angular/common';
import { Component, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
  CaseworkerService, FieldReadModule, JudicialUserModel, JurisdictionService,
  ReadJudicialUserFieldComponent, ReadStaffUserFieldComponent
} from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { Observable, Subject, of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

export const registered = true;

function field(type: string, value: unknown): CaseField {
  return Object.assign(new CaseField(), {
    id: 'identity', metadata: true, value, field_type: { id: type, type: 'Complex' }
  });
}

function judicialUser(fullName: string, knownAs = ''): JudicialUserModel {
  return {
    emailId: 'judge@example.test', fullName, idamId: 'judge-id', isJudge: 'Y', isMagistrate: 'N',
    isPanelMember: 'N', knownAs, personalCode: 'P123', surname: fullName, title: 'Judge'
  };
}

@Component({ selector: 'test-staff-host', standalone: false, template: '<ccd-read-staff-user-field [caseField]="staffField" />' })
class StaffHost { staffField = field('StaffUser', { idamId: 'staff-id' }); }

@Component({ selector: 'test-staff-empty-host', standalone: false, template: '<ccd-read-staff-user-field [caseField]="staffField" />' })
class StaffEmptyHost { staffField = field('StaffUser', {}); }

@Component({ selector: 'test-staff-null-host', standalone: false, template: '<ccd-read-staff-user-field [caseField]="staffField" />' })
class StaffNullHost { staffField = field('StaffUser', null); }

@Component({ selector: 'test-judicial-host', standalone: false, template: '<ccd-read-judicial-user-field [caseField]="judicialField" />' })
class JudicialHost { judicialField = field('JudicialUser', { personalCode: 'P123' }); }

@Component({ selector: 'test-judicial-empty-host', standalone: false, template: '<ccd-read-judicial-user-field [caseField]="judicialField" />' })
class JudicialEmptyHost { judicialField = field('JudicialUser', {}); }

async function mount<T extends object>(component: Type<T>, services: {
  caseworker?: Record<string, unknown>;
  jurisdiction?: Record<string, unknown>;
}) {
  await TestBed.configureTestingModule({
    imports: [CommonModule, FieldReadModule],
    declarations: [StaffHost, StaffEmptyHost, StaffNullHost, JudicialHost, JudicialEmptyHost],
    providers: [
      { provide: CaseworkerService, useValue: services.caseworker ?? {} },
      { provide: JurisdictionService, useValue: services.jurisdiction ?? {} }
    ]
  }).compileComponents();
  const fixture = TestBed.createComponent(component);
  fixture.detectChanges();
  return fixture;
}

function reader<T, Host>(fixture: ComponentFixture<Host>, type: Type<T>): T {
  return fixture.debugElement.query(By.directive(type)).componentInstance as T;
}

describe('migrated read-only identity fields', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('shows the caseworker name and clears the loading state', async () => {
    const getUserByIdamId = vi.fn(() => of({ firstName: 'Alex', lastName: 'Morgan' }));
    const fixture = await mount(StaffHost, { caseworker: { getUserByIdamId } });
    const component = reader(fixture, ReadStaffUserFieldComponent);
    expect(getUserByIdamId).toHaveBeenCalledWith('staff-id');
    expect(fixture.nativeElement.textContent).toContain('Alex Morgan');
    expect(component.showSpinner).toBe(false);
  });

  it('falls back to judicial full name when the staff lookup misses', async () => {
    const getJudicialUserByIdamId = vi.fn(() => of(judicialUser('Judge Alex')));
    const fixture = await mount(StaffHost, {
      caseworker: { getUserByIdamId: () => of(null) }, jurisdiction: { getJudicialUserByIdamId }
    });
    expect(getJudicialUserByIdamId).toHaveBeenCalledWith('staff-id');
    expect(fixture.nativeElement.textContent).toContain('Judge Alex');
  });

  it('uses known-as when a judicial full name is absent', async () => {
    const fixture = await mount(StaffHost, {
      caseworker: { getUserByIdamId: () => throwError(() => new Error('staff lookup failed')) },
      jurisdiction: { getJudicialUserByIdamId: () => of(judicialUser('', 'Alex')) }
    });
    expect(fixture.nativeElement.textContent).toContain('Alex');
    expect(reader(fixture, ReadStaffUserFieldComponent).showSpinner).toBe(false);
  });

  it('falls back to judicial full name when the staff lookup fails', async () => {
    const getJudicialUserByIdamId = vi.fn(() => of(judicialUser('Judge Alex')));
    const fixture = await mount(StaffHost, {
      caseworker: { getUserByIdamId: () => throwError(() => new Error('staff lookup failed')) },
      jurisdiction: { getJudicialUserByIdamId }
    });
    expect(getJudicialUserByIdamId).toHaveBeenCalledWith('staff-id');
    expect(fixture.nativeElement.textContent).toContain('Judge Alex');
  });

  it('clears the spinner when neither identity service can resolve a staff user', async () => {
    const fixture = await mount(StaffHost, {
      caseworker: { getUserByIdamId: () => of(null) },
      jurisdiction: { getJudicialUserByIdamId: () => throwError(() => new Error('judicial lookup failed')) }
    });
    expect(fixture.nativeElement.textContent.trim()).toBe('');
    expect(reader(fixture, ReadStaffUserFieldComponent).showSpinner).toBe(false);
  });

  it('keeps the staff name empty when the judicial fallback has no result', async () => {
    const fixture = await mount(StaffHost, {
      caseworker: { getUserByIdamId: () => of(null) },
      jurisdiction: { getJudicialUserByIdamId: () => of(null) }
    });
    expect(fixture.nativeElement.textContent.trim()).toBe('');
  });

  it('uses an empty label when a judicial identity has no full name or known-as value', async () => {
    const fixture = await mount(StaffHost, {
      caseworker: { getUserByIdamId: () => of(null) },
      jurisdiction: { getJudicialUserByIdamId: () => of(judicialUser('', '')) }
    });
    expect(fixture.nativeElement.textContent.trim()).toBe('');
  });

  it('does not request a staff identity when the saved value has no idam id', async () => {
    const getUserByIdamId = vi.fn();
    const getJudicialUserByIdamId = vi.fn();
    const fixture = await mount(StaffEmptyHost, {
      caseworker: { getUserByIdamId }, jurisdiction: { getJudicialUserByIdamId }
    });
    expect(getUserByIdamId).not.toHaveBeenCalled();
    expect(getJudicialUserByIdamId).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent.trim()).toBe('');
  });

  it('does not request either identity service when the persisted staff value is null', async () => {
    const getUserByIdamId = vi.fn();
    const getJudicialUserByIdamId = vi.fn();
    const fixture = await mount(StaffNullHost, {
      caseworker: { getUserByIdamId }, jurisdiction: { getJudicialUserByIdamId }
    });
    expect(getUserByIdamId).not.toHaveBeenCalled();
    expect(getJudicialUserByIdamId).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent.trim()).toBe('');
  });

  it('renders the first judicial match with its email address', async () => {
    const searchJudicialUsersByPersonalCodes = vi.fn(() => of([judicialUser('Judge Morgan'), judicialUser('Ignored')]));
    const fixture = await mount(JudicialHost, { jurisdiction: { searchJudicialUsersByPersonalCodes } });
    expect(searchJudicialUsersByPersonalCodes).toHaveBeenCalledWith(['P123']);
    expect(fixture.nativeElement.textContent).toContain('Judge Morgan (judge@example.test)');
    expect(fixture.nativeElement.textContent).not.toContain('Ignored');
  });

  it('renders nothing when the judicial lookup returns no matches', async () => {
    const searchJudicialUsersByPersonalCodes = vi.fn(() => of([]));
    const fixture = await mount(JudicialHost, { jurisdiction: { searchJudicialUsersByPersonalCodes } });
    expect(fixture.nativeElement.textContent.trim()).toBe('');
    expect(searchJudicialUsersByPersonalCodes).toHaveBeenCalledTimes(1);
  });

  it('does not request a judicial identity when no personal code exists', async () => {
    const searchJudicialUsersByPersonalCodes = vi.fn();
    const fixture = await mount(JudicialEmptyHost, { jurisdiction: { searchJudicialUsersByPersonalCodes } });
    expect(fixture.nativeElement.textContent.trim()).toBe('');
    fixture.destroy();
    expect(searchJudicialUsersByPersonalCodes).not.toHaveBeenCalled();
  });

  it('renders nothing when the judicial lookup response is null', async () => {
    const fixture = await mount(JudicialHost, {
      jurisdiction: { searchJudicialUsersByPersonalCodes: () => of(null) }
    });
    expect(fixture.nativeElement.textContent.trim()).toBe('');
  });

  it('renders nothing when the judicial lookup contains an empty entry', async () => {
    const fixture = await mount(JudicialHost, {
      jurisdiction: { searchJudicialUsersByPersonalCodes: () => of([null as unknown as JudicialUserModel]) }
    });
    expect(fixture.nativeElement.textContent.trim()).toBe('');
  });

  it('unsubscribes from an in-flight judicial lookup when destroyed', async () => {
    const response = new Subject<JudicialUserModel[]>();
    let tornDown = false;
    const searchJudicialUsersByPersonalCodes = vi.fn(() => new Observable<JudicialUserModel[]>(subscriber => {
      const subscription = response.subscribe(subscriber);
      return () => { tornDown = true; subscription.unsubscribe(); };
    }));
    const fixture = await mount(JudicialHost, { jurisdiction: { searchJudicialUsersByPersonalCodes } });
    expect(reader(fixture, ReadJudicialUserFieldComponent).sub.closed).toBe(false);
    fixture.destroy();
    expect(tornDown).toBe(true);
  });
});
