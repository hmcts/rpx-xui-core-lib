import { OrganisationConverter } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { describe, expect, it } from 'vitest';

describe('Organisation address conversion contracts', () => {
  it('joins every populated address line in order and retains organisation identity', () => {
    const converter = new OrganisationConverter();

    expect(converter.toSimpleOrganisationModel({
      organisationIdentifier: 'ORG-1', name: 'Example Chambers', addressLine1: '1 Court Road',
      addressLine2: 'Building A', addressLine3: 'Floor 2', townCity: 'London', county: 'Greater London',
      country: 'England', postCode: 'SW1A 1AA'
    })).toEqual({
      organisationIdentifier: 'ORG-1', name: 'Example Chambers',
      address: '1 Court Road<br>Building A<br>Floor 2<br>London<br>Greater London<br>England<br>SW1A 1AA<br>'
    });
  });

  it('returns an empty address when no address parts are present', () => {
    const converter = new OrganisationConverter();

    expect(converter.toSimpleOrganisationModel({
      organisationIdentifier: 'ORG-2', name: 'Address pending', addressLine1: '', addressLine2: '', addressLine3: '',
      townCity: '', county: '', country: '', postCode: ''
    })).toEqual({ organisationIdentifier: 'ORG-2', name: 'Address pending', address: '' });
  });
});
