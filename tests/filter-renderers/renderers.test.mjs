import '@angular/compiler';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FormArray, FormControl, FormGroup } from '@angular/forms';
import { MatOptionSelectionChange } from '@angular/material/core';
import { Subject } from 'rxjs';
import { FindLocationComponent } from '@hmcts/rpx-xui-core-lib/ui/find-location';
import { FindServiceComponent } from '@hmcts/rpx-xui-core-lib/ui/find-service';
import { SearchLocationComponent } from '@hmcts/rpx-xui-core-lib/ui/search-location';
import { SearchServiceComponent } from '@hmcts/rpx-xui-core-lib/ui/search-service';

const alpha = { key: 'A', label: 'Alpha service' };
const beta = { key: 'B', label: 'Beta service' };
const all = { key: 'All', label: 'All', selectAll: true };
const locations = ['A', 'B', 'C'].map(key => ({ epimms_id: key, site_name: `Court ${key}` }));

function setupLocation(maxSelected = 3, selected = []) {
  const component = new FindLocationComponent();
  const selectedLocations = new FormArray(selected.map(value => new FormControl(value)));
  const submission = new Subject();
  let resets = 0;
  component.searchLocationComponent = new SearchLocationComponent(null, null, null);
  component.searchLocationComponent.searchTermFormControl.valueChanges.subscribe(() => { resets++; });
  component.form = new FormGroup({ locations: selectedLocations });
  component.field = { name: 'locations', type: 'find-location', minSelected: 0, maxSelected, options: [], findLocationField: 'services' };
  component.fields = [];
  component.formSubmissionEvent$ = submission;
  component.ngOnInit();
  return { component, selectedLocations, submission, resetCount: () => resets };
}

function setupService(field = {}) {
  const component = new FindServiceComponent();
  const selectedServices = new FormArray([]);
  const submission = new Subject();
  const search = new SearchServiceComponent();
  component.searchServiceComponent = search;
  component.field = { name: 'services', type: 'find-service', minSelected: 0, maxSelected: 3, options: [beta, all, alpha], enableAddButton: true, ...field };
  component.form = new FormGroup({ services: selectedServices });
  component.formSubmissionEvent$ = submission;
  return { component, selectedServices, submission, search };
}

test('disabling a location search clears all three selections and resets its search term once', () => {
  const { component, selectedLocations, resetCount } = setupLocation(3, locations);
  component.disabled = true;
  assert.deepEqual(selectedLocations.value, []);
  assert.equal(resetCount(), 1);
  assert.equal(component.disabled, null);
});

test('disabling a location search changes native control state without emitting a search term', () => {
  const component = new SearchLocationComponent(null, null, null);
  const values = [];
  const statuses = [];
  component.searchTermFormControl.valueChanges.subscribe(value => values.push(value));
  component.searchTermFormControl.statusChanges.subscribe(status => statuses.push(status));
  component.searchTermFormControl.setValue('draft');

  component.disabled = true;

  assert.equal(component.disabled, true);
  assert.equal(component.searchTermFormControl.disabled, true);
  assert.equal(component.searchTermFormControl.value, 'draft');
  assert.deepEqual(values, ['draft']);
  assert.deepEqual(statuses, ['VALID']);

  component.disabled = null;

  assert.equal(component.disabled, null);
  assert.equal(component.searchTermFormControl.enabled, true);
  assert.equal(component.searchTermFormControl.value, 'draft');
  assert.deepEqual(values, ['draft']);
  assert.deepEqual(statuses, ['VALID']);
});

test('Core SearchLocation extended input permits modern numeric and Delete keys while the legacy default filters keyCodes', () => {
  const component = new SearchLocationComponent(null, null, null);
  const prevented = new Set();
  const keyEvent = (id, key, keyCode) => /** @type {KeyboardEvent} */ ({
    key,
    keyCode,
    preventDefault() { prevented.add(id); }
  });
  const modernDigit = keyEvent('modern-digit', '7', 55);
  const modernDelete = keyEvent('modern-delete', 'Delete', 46);
  const legacyDigit = keyEvent('legacy-digit', undefined, 49);
  const legacyLetter = keyEvent('legacy-letter', undefined, 65);

  component.onKeyDown(legacyDigit);
  component.onKeyDown(legacyLetter);
  component.allowExtendedInput = true;
  component.onKeyDown(modernDigit);
  component.onKeyDown(modernDelete);

  assert.equal(prevented.has('modern-digit'), false);
  assert.equal(prevented.has('modern-delete'), false);
  assert.equal(prevented.has('legacy-digit'), true);
  assert.equal(prevented.has('legacy-letter'), false);
});

test('location lookup preserves the fallback, scalar values and ordered checkbox service keys', () => {
  const { component } = setupLocation();
  component.services = 'A';
  assert.equal(component.serviceIds, 'SSCS,IA');

  component.fields = [{
    name: 'services', type: 'checkbox', minSelected: 0, maxSelected: 2,
    options: [{ key: 'services_all', label: 'All' }, alpha, beta],
  }];
  component.services = 'B';
  assert.equal(component.serviceIds, 'B');
  component.services = [true, false, 'checked'];
  assert.equal(component.serviceIds, 'B');
  component.services = [true, true, true];
  assert.equal(component.serviceIds, 'A,B');
  component.services = [true, false, false];
  assert.equal(component.serviceIds, '');
});

test('location selection commits via Add, removes by ID without a search event and resets on submission', () => {
  const { component, selectedLocations, submission, resetCount } = setupLocation();
  let searchChanges = 0;
  component.locationFieldChanged.subscribe(() => { searchChanges++; });
  component.onLocationSelected(locations[0]);
  assert.deepEqual(selectedLocations.value, []);
  component.addLocation();
  assert.deepEqual(selectedLocations.value, [locations[0]]);
  component.onLocationSelected({ ...locations[0] });
  component.addLocation();
  assert.deepEqual(selectedLocations.value, [locations[0]]);
  component.removeLocation({ ...locations[0] });
  assert.deepEqual(selectedLocations.value, []);
  assert.equal(searchChanges, 0);
  component.onSearchInputChanged();
  assert.equal(searchChanges, 1);

  submission.next();
  assert.equal(resetCount(), 2);
  component.ngOnDestroy();
  submission.next();
  assert.equal(resetCount(), 2);
});

test('single location selection commits immediately, survives submission and clears on typing', () => {
  const { component, selectedLocations, submission, resetCount } = setupLocation(1);
  component.onLocationSelected(locations[0]);
  component.onLocationSelected(locations[1]);
  assert.deepEqual(selectedLocations.value, [locations[1]]);
  submission.next();
  assert.equal(resetCount(), 0);
  component.onInputChanged(null);
  assert.deepEqual(selectedLocations.value, [locations[1]]);
  component.onInputChanged('court');
  assert.deepEqual(selectedLocations.value, []);
  submission.next();
  assert.equal(resetCount(), 1);
});

test('removing Select All clears the service form and emits exactly once after the form and tags update', () => {
  const { component, selectedServices } = setupService();
  component.ngOnInit();
  const changes = [];
  component.serviceFieldChanged.subscribe(() => {
    changes.push({ form: selectedServices.value, tags: component.selectedServices });
  });

  component.onOptionSelected(all);
  assert.deepEqual(selectedServices.value, []);
  component.addOption(component.tempSelectedService);
  assert.deepEqual(changes, [{ form: [alpha, beta], tags: [all] }]);
  component.removeOption(all);
  assert.deepEqual(selectedServices.value, []);
  assert.deepEqual(changes, [{ form: [alpha, beta], tags: [all] }, { form: [], tags: [] }]);
});

test('service defaults, replacement of All and removal use the configured option objects', () => {
  const { component, selectedServices } = setupService({ defaultOption: all });
  component.ngOnInit();
  assert.deepEqual(component.selectedServices, [all]);
  assert.deepEqual(selectedServices.value, [alpha, beta]);
  let changes = 0;
  component.serviceFieldChanged.subscribe(() => { changes++; });

  component.addOption(beta);
  assert.deepEqual(component.selectedServices, [beta]);
  assert.equal(selectedServices.at(0).value, beta);
  component.removeOption({ ...beta, key: 'b' });
  assert.deepEqual(selectedServices.value, []);
  assert.equal(changes, 2);
});

test('default service selection clears and repopulates the FormArray through public transitions', () => {
  const defaultOption = { key: 'A2', label: 'Applicant service' };
  const replacement = { key: 'B2', label: 'Broker service' };
  const { component, selectedServices } = setupService({
    options: [replacement, all, defaultOption],
    defaultOption,
  });

  component.ngOnInit();
  assert.deepEqual(component.selectedServices, [defaultOption]);
  assert.deepEqual(selectedServices.value, [defaultOption]);

  component.removeOption(defaultOption);
  assert.deepEqual(component.selectedServices, []);
  assert.deepEqual(selectedServices.value, []);

  component.onOptionSelected(replacement);
  assert.equal(component.tempSelectedService, replacement);
  component.addOption(component.tempSelectedService);
  assert.deepEqual(component.selectedServices, [replacement]);
  assert.deepEqual(selectedServices.value, [replacement]);
});

test('FindService stages an option without changing or emitting the populated form before Add', t => {
  const { component, selectedServices } = setupService({
    enableAddButton: true,
    maxSelected: 2,
    defaultOption: alpha,
  });
  component.ngOnInit();
  const committedControl = selectedServices.at(0);
  const formChanges = [];
  const selectionChanges = [];
  const formSubscription = selectedServices.valueChanges.subscribe(services => formChanges.push(services));
  const selectionSubscription = component.serviceFieldChanged.subscribe(() => selectionChanges.push(selectedServices.value));
  t.after(() => {
    formSubscription.unsubscribe();
    selectionSubscription.unsubscribe();
    component.ngOnDestroy();
  });

  component.onOptionSelected(beta);
  assert.equal(component.tempSelectedService, beta);
  assert.equal(selectedServices.at(0), committedControl);
  assert.deepEqual(selectedServices.value, [alpha]);
  assert.deepEqual(formChanges, []);
  assert.deepEqual(selectionChanges, []);

  component.addOption(component.tempSelectedService);
  assert.equal(component.tempSelectedService, null);
  assert.deepEqual(selectedServices.value, [alpha, beta]);
  assert.deepEqual(formChanges, [[alpha, beta]]);
  assert.deepEqual(selectionChanges, [[alpha, beta]]);
});

test('FindService leaves the selected services unchanged when the removed option is absent', () => {
  const { component, selectedServices } = setupService();
  selectedServices.push([new FormControl(alpha), new FormControl(beta)]);

  component.removeOption({ key: 'missing', label: 'Missing service' });

  assert.deepEqual(selectedServices.value, [alpha, beta]);
});

test('service submission clears a draft term, keeps an immediate single selection and unsubscribes on destroy', () => {
  const draft = setupService();
  draft.component.ngOnInit();
  draft.search.searchTerm = 'draft';
  draft.submission.next();
  assert.equal(draft.search.searchTerm, '');
  draft.component.ngOnDestroy();
  draft.search.searchTerm = 'after destroy';
  draft.submission.next();
  assert.equal(draft.search.searchTerm, 'after destroy');

  const single = setupService({ maxSelected: 1, enableAddButton: false });
  single.component.ngOnInit();
  let changes = 0;
  single.component.serviceFieldChanged.subscribe(() => { changes++; });
  single.search.searchTerm = beta.label;
  single.component.onOptionSelected(beta);
  assert.deepEqual(single.selectedServices.value, [beta]);
  assert.equal(changes, 1);
  single.submission.next();
  assert.equal(single.search.searchTerm, beta.label);
});

test('search service filters by unselected key and case-insensitive label and emits the configured option', () => {
  const component = new SearchServiceComponent();
  component.options = [alpha, beta, all];
  component.selectedOptions = [{ ...beta, label: 'Different label' }];
  const terms = [];
  component.searchTermChange.subscribe(term => terms.push(term));
  const selections = [];
  component.optionChanged.subscribe(option => selections.push(option));

  component.onSearchTermChanged('AL');
  assert.deepEqual(component.filteredOptions, [alpha, all]);
  component.onSearchTermChanged('ALP');
  assert.deepEqual(component.filteredOptions, [alpha]);
  for (const selected of [false, true]) {
    const source = /** @type {import('@angular/material/core').MatOption} */ (
      /** @type {unknown} */ ({ value: alpha.label, selected })
    );
    component.onSelectionChanged(new MatOptionSelectionChange(source));
  }
  assert.deepEqual(selections, [alpha]);
  assert.equal(selections[0], alpha);
  component.resetSearchTerm();
  assert.deepEqual(terms, ['AL', 'ALP', '']);
});
