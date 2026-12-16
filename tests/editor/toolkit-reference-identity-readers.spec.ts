import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
  CaseworkerService, FieldReadModule, JurisdictionService, OrganisationConverter, OrganisationService,
  provideCoreMarkdown
} from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { of } from 'rxjs';
import type {} from '@vitest/browser/matchers';
import { afterEach, describe, expect, it, vi } from 'vitest';

export const registered = true;

function readField(id: string, type: string, label: string, value: unknown): CaseField {
  return Object.assign(new CaseField(), {
    id, label, value, metadata: true, display_context: 'READONLY',
    field_type: { id: type, type: 'Complex' }
  });
}

@Component({
  standalone: false,
  template: `
    <ccd-read-organisation-field data-testid="organisation" [caseField]="organisation" />
    <ccd-read-judicial-user-field data-testid="judicial" [caseField]="judicial" />
    <ccd-read-staff-user-field data-testid="staff" [caseField]="staff" />
    <ccd-read-staff-user-field data-testid="staff-fallback" [caseField]="staffFallback" />
  `
})
class ReferenceIdentityHost {
  readonly organisation = readField('reference-organisation', 'Organisation', 'Organisation', { OrganisationID: 'ORG-123' });
  readonly judicial = readField('reference-judicial', 'JudicialUser', 'Judicial user', { personalCode: 'JUD-123' });
  readonly staff = readField('reference-staff', 'StaffUser', 'Staff user', { idamId: 'staff-123' });
  readonly staffFallback = readField('reference-staff-judicial', 'StaffUser', 'Judicial fallback', { idamId: 'judicial-123' });
}

describe('Toolkit reference identity read parity', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('renders the selected organisation, judicial identity and independent staff fallback together', async () => {
    const getActiveOrganisations = vi.fn(() => of([
      { organisationIdentifier: 'ORG-OTHER', name: 'Other Organisation', addressLine1: '2 Test Street' },
      {
        organisationIdentifier: 'ORG-123', name: 'Reference Organisation', addressLine1: '1 Test Street',
        townCity: 'London', country: 'UK', postCode: 'SW1A 1AA'
      }
    ]));
    const getUserByIdamId = vi.fn((id: string) => of(
      id === 'staff-123' ? { firstName: 'Staff', lastName: 'Member' } : null
    ));
    const searchJudicialUsersByPersonalCodes = vi.fn((codes: string[]) => of(
      codes.includes('JUD-123') ? [{ fullName: 'Judicial Reader', emailId: 'judicial@example.test' }] : []
    ));
    const getJudicialUserByIdamId = vi.fn((id: string) => of(
      id === 'judicial-123' ? { fullName: 'Judicial Fallback' } : null
    ));
    await TestBed.configureTestingModule({
      declarations: [ReferenceIdentityHost],
      imports: [FieldReadModule],
      providers: [
        provideRouter([]),
        provideCoreMarkdown(),
        OrganisationConverter,
        { provide: OrganisationService, useValue: { getActiveOrganisations } },
        { provide: CaseworkerService, useValue: { getUserByIdamId } },
        { provide: JurisdictionService, useValue: { getJudicialUserByIdamId, searchJudicialUsersByPersonalCodes } },
        { provide: RpxTranslationService, useValue: { getTranslation$: (value: string) => of(value) } }
      ]
    }).compileComponents();

    const fixture = TestBed.createComponent(ReferenceIdentityHost);
    fixture.detectChanges();
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const organisation = root.querySelector('[data-testid="organisation"]');
    expect(organisation?.textContent).toContain('Reference Organisation');
    expect(organisation?.querySelector('ccd-markdown')?.textContent).toContain('1 Test Street');
    expect(organisation?.textContent).not.toContain('Other Organisation');
    expect(root.querySelector('[data-testid="judicial"]')?.textContent?.trim()).toBe('Judicial Reader (judicial@example.test)');
    const staff = root.querySelector<HTMLElement>('[data-testid="staff"]');
    await expect.element(staff).toBeVisible();
    expect(staff?.textContent?.trim()).toBe('Staff Member');
    expect(root.querySelector('[data-testid="staff-fallback"]')?.textContent?.trim()).toBe('Judicial Fallback');

    expect(getActiveOrganisations).toHaveBeenCalledTimes(1);
    expect(searchJudicialUsersByPersonalCodes).toHaveBeenCalledExactlyOnceWith(['JUD-123']);
    expect(getUserByIdamId.mock.calls.flat().sort()).toEqual(['judicial-123', 'staff-123']);
    expect(getJudicialUserByIdamId).toHaveBeenCalledExactlyOnceWith('judicial-123');
  });
});
