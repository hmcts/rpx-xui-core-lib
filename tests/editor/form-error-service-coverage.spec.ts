import { FormArray, FormControl, FormGroup } from '@angular/forms';
import { FormErrorService } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { describe, expect, it } from 'vitest';

describe('FormErrorService migrated contracts', () => {
  const service = new FormErrorService();
  const errorKey = 'validation';

  it('maps a server error to its direct form control', () => {
    const field = new FormControl();
    const form = new FormGroup({ name: field });

    service.mapFieldErrors([{ id: 'name', message: 'Required' }], form, errorKey);

    expect(field.errors).toEqual({ [errorKey]: 'Required' });
  });

  it('maps multiple direct errors to their matching controls', () => {
    const first = new FormControl();
    const second = new FormControl();
    const form = new FormGroup({ first, second });

    service.mapFieldErrors([
      { id: 'first', message: 'First error' },
      { id: 'second', message: 'Second error' }
    ], form, errorKey);

    expect(first.errors).toEqual({ [errorKey]: 'First error' });
    expect(second.errors).toEqual({ [errorKey]: 'Second error' });
  });

  it('maps a server error through nested form groups', () => {
    const field = new FormControl();
    const form = new FormGroup({ details: new FormGroup({ address: new FormGroup({ postcode: field }) }) });

    service.mapFieldErrors([{ id: 'details.address.postcode', message: 'Invalid postcode' }], form, errorKey);

    expect(field.errors).toEqual({ [errorKey]: 'Invalid postcode' });
  });

  it('leaves controls unchanged when a direct field is unknown', () => {
    const field = new FormControl();
    const form = new FormGroup({ name: field });

    service.mapFieldErrors([{ id: 'missing', message: 'Unknown field' }], form, errorKey);

    expect(field.errors).toBeNull();
  });

  it('leaves controls unchanged when a nested field is unknown', () => {
    const field = new FormControl();
    const form = new FormGroup({ details: new FormGroup({ name: field }) });

    service.mapFieldErrors([{ id: 'details.missing', message: 'Unknown field' }], form, errorKey);

    expect(field.errors).toBeNull();
  });

  it('stops traversing when an intermediate group is unknown', () => {
    const field = new FormControl();
    const form = new FormGroup({ details: new FormGroup({ name: field }) });

    service.mapFieldErrors([{ id: 'missing.name.value', message: 'Unknown group' }], form, errorKey);

    expect(field.errors).toBeNull();
  });

  it('does nothing when the server returns no field errors', () => {
    const field = new FormControl();
    const form = new FormGroup({ name: field });

    service.mapFieldErrors([], form, errorKey);

    expect(field.errors).toBeNull();
  });

  it('skips a missing collection row and still maps later server errors', () => {
    const name = new FormControl('saved');
    const form = new FormGroup({ people: new FormArray([new FormGroup({ value: new FormGroup({ name }) })]) });
    expect(() => service.mapFieldErrors([
      { id: 'people.3.name', message: 'Removed row' },
      { id: 'people.0.name.extra', message: 'Invalid leaf path' },
      { id: 'people.0.name', message: 'Current row' }
    ], form, errorKey)).not.toThrow();
    expect(name.errors).toEqual({ [errorKey]: 'Current row' });
  });

  it('maps a server error into a value-wrapped field in a collection row', () => {
    const field = new FormControl();
    const row = new FormGroup({ value: new FormGroup({ name: field }) });
    const form = new FormGroup({ people: new FormArray([row]) });

    service.mapFieldErrors([{ id: 'people.0.name', message: 'Name is required' }], form, errorKey);

    expect(field.errors).toEqual({ [errorKey]: 'Name is required' });
  });

  it('maps a server error into an unwrapped field in a collection row', () => {
    const field = new FormControl();
    const row = new FormGroup({ name: field });
    const form = new FormGroup({ people: new FormArray([row]) });

    service.mapFieldErrors([{ id: 'people.0.name', message: 'Name is required' }], form, errorKey);

    expect(field.errors).toEqual({ [errorKey]: 'Name is required' });
  });
});
