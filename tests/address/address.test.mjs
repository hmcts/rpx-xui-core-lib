import '@angular/compiler';
import assert from 'node:assert/strict';
import { firstValueFrom, of, Subject, throwError } from 'rxjs';
import { FormControl, FormGroup } from '@angular/forms';
import { test } from 'node:test';
import {
  AddressMessageEnum,
  AddressModel as UiAddressModel,
  AddressOption,
  AddressService as UiAddressService,
  WriteAddressFieldComponent,
} from '@hmcts/rpx-xui-core-lib/ui/address';
import { AddressModel, AddressService } from '@hmcts/rpx-xui-core-lib/address/lookup';

/** @param {unknown} http */
const createService = http => new AddressService(/** @type {import('@angular/common/http').HttpClient} */ (http));

test('address service preserves the external postcode endpoint and formats returned models', async () => {
  const calls = [];
  const http = {
    get: (...args) => {
      calls.push(args);
      return of({ results: [{ DPA: {
        CLASSIFICATION_CODE: 'CM',
        BUILDING_NUMBER: '10',
        THOROUGHFARE_NAME: 'DOWNING STREET',
        POST_TOWN: 'LONDON',
        POSTCODE: 'SW1A 2AA',
      } }] });
    },
  };
  const result = await firstValueFrom(createService(http).getAddressesForPostcode('SW1A2AA'));

  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], '/external/addresses');
  assert.equal(calls[0][1].params.get('postcode'), 'SW1A2AA');
  assert.deepEqual(result[0], Object.assign(new AddressModel(), {
    addressLine1: '10 Downing Street',
    addressLine2: '',
    addressLine3: '',
    postTown: 'London',
    postCode: 'SW1A 2AA',
    country: 'United Kingdom',
  }));
});

test('address UI and lookup entries share the same public service and model constructors', async () => {
  assert.equal(UiAddressService, AddressService);
  assert.equal(UiAddressModel, AddressModel);
  const http = { get: () => of({ results: [{ DPA: {
    BUILDING_NUMBER: '10', THOROUGHFARE_NAME: 'Downing Street', POST_TOWN: 'London', POSTCODE: 'SW1A 2AA',
  } }] }) };
  const [address] = await firstValueFrom(createService(http).getAddressesForPostcode('SW1A2AA'));
  assert.ok(address instanceof AddressModel);
  assert.ok(address instanceof UiAddressModel);
});

test('address service encodes postcode delimiters as a query parameter value', () => {
  const calls = [];
  const http = { get: (...args) => { calls.push(args); return of({ results: [] }); } };
  createService(http).getAddressesForPostcode('SW1A1AA&MAXRESULTS=1#part');

  assert.equal(calls[0][0], '/external/addresses');
  assert.equal(calls[0][1].params.toString(), 'postcode=SW1A1AA%26MAXRESULTS=1%23part');
  assert.equal(calls[0][1].params.get('postcode'), 'SW1A1AA&MAXRESULTS=1#part');
});

test('address service returns an empty list without a request for an empty postcode', async () => {
  const http = { get: () => assert.fail('empty postcode must not call HttpClient') };
  assert.deepEqual(await firstValueFrom(createService(http).getAddressesForPostcode('')), []);
});

test('address service propagates postcode lookup failures', async context => {
  const failure = new Error('postcode lookup failed');
  const service = createService({ get: () => throwError(() => failure) });
  await assert.rejects(firstValueFrom(service.getAddressesForPostcode('SW1A2AA')), failure);

  const log = context.mock.method(console, 'error', () => {});
  let available = false;
  const component = new WriteAddressFieldComponent(createService({
    get: () => available ? of({ results: [] }) : throwError(() => ({ status: 503, url: '/external/addresses?postcode=SW1A2AA' })),
  }));
  component.formGroup = new FormGroup({ address: new FormControl({}) });
  component.ngOnInit();
  component.addressFormGroup.get('postcode').setValue('SW1A 2AA');
  component.findAddress();
  assert.equal(component.lookupFailed, true);
  assert.equal(component.addressSelectable, false);
  assert.deepEqual(log.mock.calls[0].arguments, ['An error occurred retrieving addresses for postcode.']);

  available = true;
  component.findAddress();
  assert.equal(component.lookupFailed, false);
  assert.equal(component.addressOptions[0].description, 'No address found');
  component.ngOnDestroy();
});

test('address service drops results without a DPA record and handles a missing result list', async () => {
  const http = { get: () => of({ results: [{}, { DPA: null }] }) };
  assert.deepEqual(await firstValueFrom(createService(http).getAddressesForPostcode('SW1A2AA')), []);
  assert.deepEqual(await firstValueFrom(createService({ get: () => of({}) }).getAddressesForPostcode('SW1A2AA')), []);
});

test('address models and address option labels keep the CommonLib public field contract', () => {
  const address = Object.assign(new AddressModel(), {
    addressLine1: '10 Downing Street',
    addressLine2: 'Westminster',
    addressLine3: '',
    postTown: 'London',
    postCode: 'SW1A 2AA',
    country: 'United Kingdom',
  });
  const option = new AddressOption(address, null);

  assert.equal(option.description, '10 Downing Street, Westminster, London');
  assert.equal(option.value, address);
  assert.equal(AddressMessageEnum.NO_OPTION_SELECTED, 'Select an option');
});

test('address option keeps the supplied default row label without inventing an address value', () => {
  const option = new AddressOption(undefined, 'No address found');
  assert.equal(option.description, 'No address found');
  assert.equal(option.value, undefined);
});

test('address component rejects a blank postcode and emits the CommonLib lookup outputs', () => {
  let requested = false;
  const service = createService({ get: () => { requested = true; return of([]); } });
  const component = new WriteAddressFieldComponent(service);
  component.formGroup = new FormGroup({ address: new FormControl({}) });
  /** @type {boolean[]} */ const reset = [];
  /** @type {boolean[]} */ const canSelect = [];
  component.resetSubmission.subscribe(() => reset.push(true));
  component.canSelectAddress.subscribe(value => canSelect.push(value));
  component.ngOnInit();

  component.findAddress();
  assert.equal(component.missingPostcode, true);
  assert.equal(requested, false);
  assert.deepEqual(reset, [true]);
  assert.deepEqual(canSelect, [false]);
});

test('address component removes all postcode whitespace before lookup', () => {
  const requested = [];
  const component = new WriteAddressFieldComponent(createService({ get: (_url, options) => { requested.push(options.params.get('postcode')); return of([]); } }));
  component.formGroup = new FormGroup({ address: new FormControl({}) });
  component.ngOnInit();
  component.addressFormGroup.get('postcode').setValue('sw1a\t 1aa');

  component.findAddress();
  assert.deepEqual(requested, ['SW1A1AA']);
});

test('address component ignores a stale postcode response after a newer lookup starts', () => {
  const requests = [];
  const service = {
    getAddressesForPostcode: postcode => {
      const response = new Subject();
      requests.push({ postcode, response });
      return response;
    },
  };
  const component = new WriteAddressFieldComponent(/** @type {AddressService} */ (/** @type {unknown} */ (service)));
  component.formGroup = new FormGroup({ address: new FormControl({}) });
  component.ngOnInit();
  component.addressFormGroup.get('postcode').setValue('SW1A1AA');
  component.findAddress();
  component.addressFormGroup.get('postcode').setValue('SW1A2AA');
  component.findAddress();

  requests[1].response.next([Object.assign(new AddressModel(), { addressLine1: 'New postcode' })]);
  requests[0].response.next([Object.assign(new AddressModel(), { addressLine1: 'Old postcode' })]);
  assert.equal(component.addressOptions[1].value.addressLine1, 'New postcode');
  component.findAddress();
  component.addressFormGroup.get('postcode').setValue('SW1A3AA');
  assert.equal(requests[2].response.observed, false);
  requests[2].response.error({ status: 503 });
  assert.equal(component.lookupFailed, false);
  assert.equal(component.addressOptions, undefined);
  component.findAddress();
  component.blankAddress();
  assert.equal(requests[3].response.observed, false);
  requests[3].response.error({ status: 503 });
  assert.equal(component.lookupFailed, false);
  assert.equal(component.addressOptions, undefined);
  component.ngOnDestroy();
});

test('address component retains manual and international selection events', () => {
  const component = new WriteAddressFieldComponent(createService({ get: () => of([]) }));
  component.formGroup = new FormGroup({ address: new FormControl({}) });
  let startedInternational = 0;
  /** @type {boolean | undefined} */ let selectedInternational;
  component.internationalMode = true;
  component.internationalModeStart.subscribe(() => { startedInternational += 1; });
  component.ukAddressOptionSelected.subscribe(value => { selectedInternational = value; });
  component.blankAddress();
  component.setInternationalAddress(true);
  assert.equal(startedInternational, 1);
  assert.equal(selectedInternational, true);
});
