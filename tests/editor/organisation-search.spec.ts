import { FormControl, FormGroup } from '@angular/forms';
import { describe, expect, it } from 'vitest';
import { firstValueFrom, of } from 'rxjs';
import { WriteOrganisationFieldComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/organisation/write-organisation-field.component';

export const registered = true;

describe('Organisation search migration contract', () => {
  it('prioritises full matches and falls back to word matches without duplicates', () => {
    const converter = { toSimpleOrganisationModel: (organisation: unknown) => organisation };
    const component = new WriteOrganisationFieldComponent({} as unknown as ConstructorParameters<typeof WriteOrganisationFieldComponent>[0], converter as unknown as ConstructorParameters<typeof WriteOrganisationFieldComponent>[1], { getSessionStorage: (): null => null } as unknown as ConstructorParameters<typeof WriteOrganisationFieldComponent>[2]);
    const organisations = [
      { organisationIdentifier: '1', name: 'Alpha Legal', postCode: 'SW1 1AA' },
      { organisationIdentifier: '2', name: 'Beta Legal', postCode: 'EC1 2BB' }
    ] as unknown as Parameters<typeof component.searchOrg>[0];
    expect(component.searchOrg(organisations, 'alpha').map(item => item.organisationIdentifier)).toEqual(['1']);
    expect(component.searchOrg(organisations, 'beta missing').map(item => item.organisationIdentifier)).toEqual(['2']);
  });

  it('matches searches across every supported organisation address and identity field', () => {
    const converter = { toSimpleOrganisationModel: (organisation: unknown) => organisation };
    const component = new WriteOrganisationFieldComponent({} as never, converter as never, { getSessionStorage: (): string | null => null } as never);
    const searchableFields = [
      'postCode', 'name', 'addressLine1', 'addressLine2', 'addressLine3', 'townCity', 'county', 'country'
    ];

    for (const field of searchableFields) {
      const organisation = { organisationIdentifier: field, [field]: 'Findable value' };
      expect(component.searchOrg([organisation] as never, 'findable').map(item => item.organisationIdentifier)).toEqual([field]);
    }
    expect(component.searchOrg([{ organisationIdentifier: 'empty' }] as never, 'no match')).toEqual([]);
  });

  it('caps results at one hundred and does not duplicate exact results in the word-match phase', () => {
    const converter = { toSimpleOrganisationModel: (organisation: unknown) => organisation };
    const component = new WriteOrganisationFieldComponent({} as never, converter as never, { getSessionStorage: (): string | null => null } as never);
    const organisations = Array.from({ length: 101 }, (_, index) => ({
      organisationIdentifier: String(index), name: `Example ${index} Office`
    }));

    const results = component.searchOrg(organisations as never, 'example office');

    expect(results).toHaveLength(100);
    expect(new Set(results.map(item => item.organisationIdentifier)).size).toBe(100);
  });

  it('returns no search results for short input and publishes matching results for a longer query', async () => {
    const organisations = [{ organisationIdentifier: '1', name: 'North Legal Office' }];
    const component = new WriteOrganisationFieldComponent(
      { getActiveOrganisations: () => of(organisations) } as never,
      { toSimpleOrganisationModel: (organisation: unknown) => organisation } as never,
      { getSessionStorage: (): string | null => null } as never
    );

    component.onSearchOrg('n');
    await expect(firstValueFrom(component.simpleOrganisations$)).resolves.toEqual([]);
    component.organisations$ = of(organisations as never);
    component.onSearchOrg('legal');
    await expect(firstValueFrom(component.simpleOrganisations$)).resolves.toEqual(organisations);
  });

  it('preselects the user organisation when configured and inherits the parent hidden-value policy', () => {
    const caseField = {
      value: null as Record<string, unknown> | null,
      retain_hidden_value: true,
      field_type: { type: 'Complex', complex_fields: [{ id: 'OrganisationID', retain_hidden_value: false }] }
    };
    const component = new WriteOrganisationFieldComponent(
      { getActiveOrganisations: () => of([]) } as never,
      { toSimpleOrganisationModel: (organisation: unknown) => organisation } as never,
      { getSessionStorage: () => JSON.stringify({ organisationIdentifier: 'ORG-1', name: 'Example Org' }) } as never
    );
    Object.assign(component, {
      caseField,
      parent: new FormGroup({ PrepopulateToUsersOrganisation: new FormControl('yes') }),
      registerControl: (): FormGroup => new FormGroup({}), addValidators: (): void => {}
    });

    component.ngOnInit();

    expect(caseField.value).toEqual({ OrganisationID: 'ORG-1', OrganisationName: 'Example Org' });
    expect(component.organisationIDFormControl.value).toBe('ORG-1');
    expect(component.searchOrgTextFormControl.disabled).toBe(true);
    expect(caseField.field_type.complex_fields[0].retain_hidden_value).toBe(true);
  });

  it('selects and clears an organisation while keeping both model and form values aligned', () => {
    const component = new WriteOrganisationFieldComponent({} as never, {} as never, { getSessionStorage: (): string | null => null } as never);
    const caseField = { value: {} as Record<string, unknown> };
    const form = new FormGroup({ OrganisationID: new FormControl(null), OrganisationName: new FormControl(null) });
    Object.assign(component, {
      caseField, organisationIDFormControl: form.get('OrganisationID'), organisationNameFormControl: form.get('OrganisationName'),
      organisationFormGroup: form, searchOrgTextFormControl: new FormControl('search')
    });
    const selected = { organisationIdentifier: 'ORG-2', name: 'Second Org', address: 'Street' };

    component.selectOrg(selected);
    expect(caseField.value).toEqual({ OrganisationID: 'ORG-2', OrganisationName: 'Second Org' });
    expect(form.value).toEqual({ OrganisationID: 'ORG-2', OrganisationName: 'Second Org' });
    expect(component.searchOrgTextFormControl.disabled).toBe(true);

    component.deSelectOrg();
    expect(caseField.value).toEqual({ OrganisationID: null, OrganisationName: null });
    expect(form.value).toEqual({ OrganisationID: null, OrganisationName: null });
    expect(component.searchOrgTextFormControl.enabled).toBe(true);
  });
});
