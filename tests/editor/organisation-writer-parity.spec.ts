import { FormControl, FormGroup } from '@angular/forms';
import { firstValueFrom, of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { WriteOrganisationFieldComponent } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { OrganisationConverter } from '@hmcts/rpx-xui-core-lib/case/read-fields';

export const registered = true;

function writer(organisations: object[] = []): WriteOrganisationFieldComponent {
  return new WriteOrganisationFieldComponent(
    { getActiveOrganisations: () => of(organisations) } as never,
    new OrganisationConverter(),
    { getSessionStorage: (): null => null } as never
  );
}

function organisationField(value: unknown, retainHiddenValue: boolean, mandatory: boolean) {
  return {
    value,
    retain_hidden_value: retainHiddenValue,
    field_type: {
      type: 'Complex',
      complex_fields: [
        { id: 'OrganisationID', display_context: mandatory ? 'MANDATORY' : 'OPTIONAL', field_type: { type: 'Text' }, retain_hidden_value: false },
        { id: 'OrganisationName', display_context: 'OPTIONAL', field_type: { type: 'Text' }, retain_hidden_value: false }
      ]
    }
  };
}

function initialise(component: WriteOrganisationFieldComponent, caseField: ReturnType<typeof organisationField>, parent: FormGroup): void {
  Object.assign(component, { caseField, parent, registerControl: () => new FormGroup({}) });
  component.ngOnInit();
  component.organisationIDFormControl.updateValueAndValidity();
}

describe('Organisation writer public parity contracts', () => {
  it('restores a saved organisation when prepopulation is NO and leaves an empty mandatory organisation invalid', async () => {
    const existing = writer([{ organisationIdentifier: 'ORG-2', name: 'Saved Org', addressLine1: '1 Main Street' }]);
    initialise(existing, organisationField({ OrganisationID: 'ORG-2', OrganisationName: 'Saved Org' }, false, true),
      new FormGroup({ PrepopulateToUsersOrganisation: new FormControl('NO') }));

    expect(existing.organisationIDFormControl.value).toBe('ORG-2');
    expect(existing.searchOrgTextFormControl.disabled).toBe(true);
    await expect(firstValueFrom(existing.selectedOrg$)).resolves.toEqual({
      organisationIdentifier: 'ORG-2', name: 'Saved Org', address: '1 Main Street<br>'
    });

    const empty = writer();
    initialise(empty, organisationField(null, false, true), new FormGroup({ PrepopulateToUsersOrganisation: new FormControl('NO') }));
    expect(empty.organisationIDFormControl.value).toBeNull();
    expect(empty.organisationIDFormControl.invalid).toBe(true);
    expect(empty.searchOrgTextFormControl.enabled).toBe(true);

    const populatedMandatory = writer();
    initialise(populatedMandatory, organisationField({ OrganisationID: 'ORG-3', OrganisationName: 'Required Org' }, false, true),
      new FormGroup({ PrepopulateToUsersOrganisation: new FormControl('NO') }));
    expect(populatedMandatory.organisationIDFormControl.valid).toBe(true);

    const emptyOptional = writer();
    initialise(emptyOptional, organisationField(null, false, false), new FormGroup({ PrepopulateToUsersOrganisation: new FormControl('NO') }));
    expect(emptyOptional.organisationIDFormControl.valid).toBe(true);
  });

  it('inherits the parent hidden-value policy for both organisation child fields', () => {
    const caseField = organisationField(null, true, false);
    initialise(writer(), caseField, new FormGroup({ PrepopulateToUsersOrganisation: new FormControl('NO') }));
    expect(caseField.field_type.complex_fields.map(field => field.retain_hidden_value)).toEqual([true, true]);
  });

  it('applies the two-character search threshold through onSearchOrg', async () => {
    const component = writer();
    const organisations = [
      { organisationIdentifier: 'O1', name: 'Smith LLP' },
      { organisationIdentifier: 'O2', name: 'North Legal Office' }
    ] as never;
    component.organisations$ = of(organisations);

    component.onSearchOrg('s');
    await expect(firstValueFrom(component.simpleOrganisations$)).resolves.toEqual([]);
    component.onSearchOrg('sm');
    await expect(firstValueFrom(component.simpleOrganisations$).then(results => results.map(item => item.organisationIdentifier)))
      .resolves.toEqual(['O1']);
  });

  it('normalises postcode spacing and searches combined, repeated and trailing-space terms', async () => {
    const component = writer();
    const organisations = [
      { organisationIdentifier: 'O1', name: 'Woodford solicitor', addressLine1: '12', addressLine2: 'Nithdale Role', townCity: 'Liverpool', county: 'Merseyside', country: 'UK', postCode: 'L15 5AX' },
      { organisationIdentifier: 'O2', name: 'Broker solicitor', addressLine1: '33', addressLine2: 'The square', addressLine3: 'Apps street', townCity: 'Swindon', county: 'Wiltshire', country: 'UK', postCode: 'SN1 3EB' },
      { organisationIdentifier: 'O3', name: 'The SN1 solicitor', addressLine1: 'Davidson House', addressLine2: '44', addressLine3: 'The square', townCity: 'Reading', county: 'Berkshire', country: 'UK', postCode: 'RG11EB' },
      { organisationIdentifier: 'O4', name: 'Smith LLP', addressLine1: 'Davidson House', addressLine2: '55', addressLine3: 'The square', townCity: 'Reading', county: 'Berkshire', country: 'UK', postCode: 'RG11EY' },
      { organisationIdentifier: 'O5', name: 'KMG solicitor', addressLine1: '69', addressLine2: 'Bay Crescent', townCity: 'Liverpool', county: 'Merseyside', country: 'UK', postCode: 'LA1 4RA' }
    ] as never;

    component.organisations$ = of(organisations);
    expect(component.trimAll('L15 5AX')).toBe('L155AX');
    expect(component.searchOrg(organisations, 'l155ax')).toEqual([{
      organisationIdentifier: 'O1', name: 'Woodford solicitor',
      address: '12<br>Nithdale Role<br>Liverpool<br>Merseyside<br>UK<br>L15 5AX<br>'
    }]);
    expect(component.searchOrg(organisations, 'rg1 1eb').map(item => item.organisationIdentifier)).toEqual(['O3']);
    expect(component.searchOrg(organisations, 'sn1').map(item => item.organisationIdentifier)).toEqual(['O2', 'O3']);
    expect(component.searchOrg(organisations, 'smith la1').map(item => item.organisationIdentifier)).toEqual(['O4', 'O5']);
    expect(component.searchOrg(organisations, 'smith               la1').map(item => item.organisationIdentifier)).toEqual(['O4', 'O5']);
    expect(component.searchOrg(organisations, 'smith ').map(item => item.organisationIdentifier)).toEqual(['O4']);
  });
});
