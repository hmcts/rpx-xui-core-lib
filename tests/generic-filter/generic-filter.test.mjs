import '@angular/compiler';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FormArray, FormBuilder, FormControl, FormGroup } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { CapitalizePipe } from '@hmcts/rpx-xui-core-lib/ui/capitalize';
import { GenericFilterComponent } from '@hmcts/rpx-xui-core-lib/ui/generic-filter';

const option = (key, label = key) => ({ key, label });
const makeField = (/** @type {import('@hmcts/rpx-xui-core-lib/ui/filter-state').FilterFieldConfig['type']} */ type, name, extra = {}) => ({
  type, name, minSelected: 0, maxSelected: 0, options: [], ...extra,
});
const setting = (values, id = 'filter') => ({
  id, fields: Object.entries(values).map(([name, value]) => ({ name, value })),
});

function fixture(fields, config = {}, seed = null, cached = null) {
  const calls = [];
  const givenErrors = new BehaviorSubject(null);
  const service = {
    givenErrors,
    get: () => cached,
    persist: (value, persistence) => { calls.push(['persist', value, persistence]); },
  };
  const component = new GenericFilterComponent(
    /** @type {import('@hmcts/rpx-xui-core-lib/ui/filter-state').FilterService} */ (/** @type {unknown} */ (service)),
    new FormBuilder(),
    /** @type {import('@angular/core').ChangeDetectorRef} */ (/** @type {unknown} */ ({ markForCheck() {} })),
  );
  component.config = {
    id: 'filter', fields, persistence: 'memory', applyButtonText: 'Apply',
    cancelButtonText: 'Reset to default', cancelSetting: setting({}),
    ...config,
  };
  if (seed !== null) component.settings = seed;
  component.ngOnInit();
  return { component, calls, givenErrors };
}

test('Capitalize lowers the input and capitalizes only the first character', () => {
  const pipe = new CapitalizePipe();
  assert.equal(pipe.transform('First Name'), 'First name');
  assert.equal(pipe.transform('fiRst Name'), 'First name');
  assert.equal(pipe.transform('sERVICE tYPES'), 'Service types');
  assert.equal(pipe.transform(''), '');
  assert.equal(pipe.transform(' TWO WORDS'), ' two words');
});

test('let directive exposes and updates both template context aliases', async () => {
  const { LetContext, LetDirective } = await import('@hmcts/rpx-xui-core-lib/ui/let');
  /** @type {any} */ let context = null;
  const viewContainer = /** @type {any} */ ({ createEmbeddedView(_template, value) { context = value; return {}; } });
  const directive = new LetDirective(viewContainer, /** @type {any} */ ({}));
  assert.ok(context instanceof LetContext);
  directive.xuilibLet = 'first';
  assert.equal(context.$implicit, 'first');
  assert.equal(context.xuilibLet, 'first');
  directive.xuilibLet = 'second';
  assert.equal(context.$implicit, 'second');
  assert.equal(context.xuilibLet, 'second');
  assert.equal(LetDirective.ngTemplateContextGuard(directive, context), true);
  assert.equal(LetDirective.ngTemplateContextGuard(/** @type {any} */ ({}), context), false);
});

test('let directive retains one context while its value becomes null and is restored', async () => {
  const { LetContext, LetDirective } = await import('@hmcts/rpx-xui-core-lib/ui/let');
  const embeddedViews = [];
  const viewContainer = /** @type {any} */ ({
    createEmbeddedView(_template, context) {
      embeddedViews.push(context);
      return {};
    },
  });
  const directive = new LetDirective(viewContainer, /** @type {any} */ ({}));
  const context = embeddedViews[0];

  assert.ok(context instanceof LetContext);
  directive.xuilibLet = 'initial value';
  assert.equal(context.$implicit, 'initial value');
  assert.equal(context.xuilibLet, 'initial value');

  directive.xuilibLet = null;
  assert.equal(context.$implicit, null);
  assert.equal(context.xuilibLet, null);

  directive.xuilibLet = 'restored value';
  assert.equal(context.$implicit, 'restored value');
  assert.equal(context.xuilibLet, 'restored value');
  assert.equal(embeddedViews.length, 1);
  assert.equal(embeddedViews[0], context);
});

test('all 14 field types restore their form shapes and project their saved records', () => {
  const all = { ...option('services_all'), selectAll: true };
  const alpha = option('A');
  const beta = option('B');
  const skill = option('1');
  const fields = [
    makeField('group-title', 'all FILTERS'),
    makeField('select', 'service', { options: [alpha, beta] }),
    makeField('radio', 'scope', { options: [option('All'), option('search')] }),
    makeField('checkbox', 'boxes', { options: [all, alpha, beta] }),
    makeField('checkbox-large', 'large', { options: [alpha, beta] }),
    makeField('group-select', 'grouped', { groupOptions: [{ group: 'A', options: [skill] }] }),
    makeField('text-input', 'text'),
    makeField('email-input', 'email'),
    makeField('find-person', 'person'),
    makeField('find-task-name', 'task'),
    makeField('find-service', 'services', { options: [alpha, beta] }),
    makeField('find-location', 'location'),
    makeField('find-work-type', 'work-types'),
    makeField('nested-checkbox', 'nested', { options: [skill] }),
  ];
  const initial = setting({
    service: ['A'], scope: ['search'], boxes: ['services_all', 'A', 'B'], large: ['B'],
    grouped: ['1'], text: ['Example'], email: ['example@example.com'],
    person: [{ domain: 'LEGAL_OPERATIONS', email: 'caseworker@example.com', id: 'person-1', name: 'Alex Example', knownAs: 'Alex' }],
    task: [{ task_type_id: 'review', task_type_name: 'Review task' }],
    services: [alpha], location: [{ epimms_id: 'venue-1' }], 'work-types': [option('routine')], nested: ['1'],
  });
  const { component, calls } = fixture(fields, {}, initial);
  const { form } = component;
  assert.equal(form.get('all FILTERS'), null);
  assert.deepEqual(form.get('boxes').value, [true, true, true]);
  assert.deepEqual(form.get('large').value, [false, true]);
  assert.deepEqual(form.get('nested').value, [true]);
  for (const key of ['person', 'task']) assert.ok(form.get(key) instanceof FormGroup);
  for (const key of ['services', 'location', 'work-types']) assert.ok(form.get(key) instanceof FormArray);
  for (const key of ['service', 'scope', 'grouped', 'text', 'email']) assert.ok(form.get(key) instanceof FormControl);
  component.applyFilter(form);
  assert.deepEqual(calls, [['persist', { ...initial, reset: false }, 'memory']]);
});

test('CommonLib source-shaped grouped skills sort every, single and multiple service result', () => {
  const groups = [
    { group: 'servieA', options: [option('serviceA-key1', 'Key1'), option('serviceA-key3', 'Key3'), option('serviceA-key2', 'Key2')] },
    { group: 'servieC', options: [option('serviceC-key3', 'Key3'), option('serviceC-key2', 'Key2'), option('serviceC-key1', 'Key1')] },
    { group: 'servieB', options: [option('serviceB-key2', 'Key2'), option('serviceB-key1', 'Key1'), option('serviceB-key3', 'Key3')] },
  ];
  const expected = [
    { group: 'servieA', options: [option('serviceA-key1', 'Key1'), option('serviceA-key2', 'Key2'), option('serviceA-key3', 'Key3')] },
    { group: 'servieB', options: [option('serviceB-key1', 'Key1'), option('serviceB-key2', 'Key2'), option('serviceB-key3', 'Key3')] },
    { group: 'servieC', options: [option('serviceC-key1', 'Key1'), option('serviceC-key2', 'Key2'), option('serviceC-key3', 'Key3')] },
  ];
  const { component } = fixture([makeField('group-select', 'user-skills', { groupOptions: groups })]);
  assert.deepEqual(component.filterSkillsByServices(null, component.config), expected);
  assert.deepEqual(component.filterSkillsByServices(['servieA'], component.config), expected.slice(0, 1));
  assert.deepEqual(component.filterSkillsByServices(['servieA', 'servieB'], component.config), expected.slice(0, 2));
});

test('configured defaults yield to explicit settings and the stored setting takes precedence', () => {
  const fields = [makeField('text-input', 'name')];
  const config = { cancelSetting: setting({ name: ['default'] }) };
  assert.equal(fixture(fields, config).component.form.get('name').value, 'default');
  assert.equal(fixture(fields, config, setting({ name: ['seed'] })).component.form.get('name').value, 'seed');
  const cached = setting({ name: ['cached'] });
  assert.equal(fixture(fields, config, setting({ name: ['seed'] }), cached).component.form.get('name').value, 'cached');
  assert.equal(fixture(fields, config, null, cached).component.form.get('name').value, 'cached');
});

test('a saved field with a missing value falls back to an empty string', () => {
  const malformed = { id: 'filter', fields: [{ name: 'name' }] };
  const { component } = fixture([makeField('text-input', 'name')], {}, malformed);
  assert.equal(component.form.get('name').value, '');
});

test('Apply emits the upstream public errors and callback order, then persists a valid projection', () => {
  const order = [];
  const { component, givenErrors, calls } = fixture([
    makeField('text-input', 'name', { minSelected: 3, minSelectedError: 'Three characters required' }),
    makeField('checkbox', 'roles', { options: [option('A'), option('B')], maxSelected: 1, maxSelectedError: 'At most one role' }),
    makeField('email-input', 'email', { minSelected: 1, minSelectedError: 'Email required', emailError: 'Invalid email' }),
  ], { applyButtonCallback: () => order.push(['callback', calls.length]) });
  givenErrors.subscribe(errors => order.push(['errors', errors]));
  component.form.get('name').setValue('ab');
  component.form.get('roles').setValue([true, true]);
  component.form.get('email').setValue('invalid');
  component.applyFilter(component.form);
  assert.equal(component.submitted, true);
  assert.equal(component.form.touched, true);
  assert.deepEqual(component.form.get('roles').errors, { maxLength: true });
  assert.deepEqual(givenErrors.value, [
    { name: 'name', error: 'Three characters required' },
    { name: 'roles', error: 'At most one role' },
  ]);
  assert.deepEqual(component.form.get('email').errors, { email: true });
  assert.deepEqual(order, [['errors', null], ['errors', [
    { name: 'name', error: 'Three characters required' },
    { name: 'roles', error: 'At most one role' },
  ]], ['callback', 0]]);
  assert.deepEqual(calls, []);
  component.form.get('email').setValue('');
  component.applyFilter(component.form);
  assert.deepEqual(givenErrors.value, [
    { name: 'name', error: 'Three characters required' },
    { name: 'roles', error: 'At most one role' },
    { name: 'email', error: 'Email required' },
  ]);
  assert.deepEqual(calls, []);
  component.form.patchValue({ name: 'abc', roles: [true, false], email: 'valid@example.com' });
  assert.equal(component.submitted, false);
  component.applyFilter(component.form);
  assert.deepEqual(order.slice(-2), [['errors', null], ['callback', 1]]);
  assert.deepEqual(calls, [['persist', { ...setting({ name: ['abc'], roles: ['A'], email: ['valid@example.com'] }), reset: false }, 'memory']]);
});

test('max-selected validation accepts an empty selection and reports only selections above the limit', () => {
  const { component, givenErrors } = fixture([
    makeField('checkbox', 'roles', { options: [option('A'), option('B')], maxSelected: 1, maxSelectedError: 'At most one role' }),
  ]);

  component.form.get('roles').setValue([false, false]);
  assert.equal(component.form.get('roles').errors, null);

  component.form.get('roles').setValue([true, true]);
  component.applyFilter(component.form);
  assert.deepEqual(givenErrors.value, [{ name: 'roles', error: 'At most one role' }]);
});

test('checkbox utility contracts count truthy selections and project only available option keys', () => {
  const options = [option('IA'), option('CIVIL'), option('SSCS')];
  const { component } = fixture([
    makeField('checkbox', 'selected', { options, minSelected: 2, maxSelected: 2 }),
    makeField('checkbox', 'unbounded', { options }),
    makeField('checkbox', 'empty', { options }),
  ]);
  const selected = component.form.get('selected');
  selected.setValue([false, false, false]);
  assert.deepEqual(selected.errors, { minlength: true });
  selected.setValue([true, false, false]);
  assert.deepEqual(selected.errors, { minlength: true });
  selected.setValue([true, false, true]);
  assert.equal(selected.errors, null);
  const projected = component['getSelectedValues']({
    selected: [true, false, true],
    unbounded: [false, 0, undefined, true],
    empty: [],
  }, component.config);
  assert.deepEqual(projected, [
    { name: 'selected', value: ['IA', 'SSCS'] },
    { name: 'unbounded', value: [] },
    { name: 'empty', value: [] },
  ]);
  selected.setValue([true, true, true]);
  assert.deepEqual(selected.errors, { maxLength: true });
});

test('changing a field clears every value in a dependent checkbox FormArray', () => {
  const trigger = makeField('radio', 'scope', { changeResetFields: ['roles'] });
  const { component } = fixture([
    trigger,
    makeField('checkbox', 'roles', { options: [option('A'), option('B'), option('C'), option('D')] }),
  ], {}, setting({ scope: ['all'], roles: ['A', 'B', 'C', 'D'] }));

  assert.equal((/** @type {FormArray} */ (component.form.get('roles'))).controls.length, 4);
  component.fieldChanged(trigger, component.form);
  assert.equal((/** @type {FormArray} */ (component.form.get('roles'))).controls.length, 0);
});

test('Reset, Apply and edit observe the active form, detach the old form, then unsubscribe on destroy', () => {
  const sourceDefault = setting({ example1: ['Fernando Alonso'] }, 'examples');
  const sourceFixture = fixture([
    makeField('checkbox', 'example1', { options: ['Fernando Alonso', 'Sebastian Vettel', 'Lewis Hamilton', 'Mick Schumacher', 'Lando Norris'].map(key => option(key)) }),
    makeField('radio', 'example2', { options: ['Tinky Winky', 'Dipsy', 'Laa-Laa', 'Po', 'Noo-noo'].map(key => option(key)) }),
    makeField('select', 'example3', { options: ['yellow', 'green', 'red', 'blue', 'orange'].map(key => option(key)) }),
  ], { id: 'examples', persistence: 'session', cancelSetting: sourceDefault }, setting({ example1: ['Sebastian Vettel'] }, 'examples'));
  sourceFixture.component.cancelFilter();
  assert.deepEqual(sourceFixture.calls, [['persist', { ...sourceDefault, reset: true }, 'session']]);

  const order = [];
  const defaults = setting({ name: ['default'] });
  const { component, calls, givenErrors } = fixture([makeField('text-input', 'name')], {
    cancelSetting: defaults,
    cancelButtonCallback: () => order.push(['cancel', calls.length]),
  }, setting({ name: ['seed'] }));
  givenErrors.subscribe(errors => order.push(['errors', errors]));
  const initial = component.form;
  component.cancelFilter();
  assert.notEqual(component.form, initial);
  assert.equal(component.form.get('name').value, 'default');
  assert.equal(component.submitted, false);
  assert.deepEqual(calls, [['persist', { ...defaults, reset: true }, 'memory']]);
  assert.deepEqual(order, [['errors', null], ['errors', null], ['cancel', 1]]);

  component.applyFilter(component.form);
  initial.get('name').setValue('old form edit');
  assert.equal(component.submitted, true);
  component.form.get('name').setValue('active form edit');
  assert.equal(component.submitted, false);
  component.applyFilter(component.form);
  givenErrors.next([{ name: 'name', error: 'Stale' }]);
  component.ngOnDestroy();
  component.form.get('name').setValue('edit after detach');
  assert.equal(component.submitted, true);
  assert.deepEqual(order.at(-1), ['errors', null]);
});

test('Reset restores checkbox, location and service arrays from the configured defaults before reapplying', () => {
  const stale = option('old');
  const current = option('default');
  const staleLocation = { epimms_id: 'stale-venue' };
  const defaultLocation = { epimms_id: 'default-venue' };
  const fields = [
    makeField('checkbox', 'checkboxes', { options: [stale, current] }),
    makeField('find-location', 'location'),
    makeField('find-service', 'services', { options: [stale, current] }),
  ];
  const seed = setting({ checkboxes: ['old'], location: [staleLocation], services: [stale] });
  const defaults = setting({ checkboxes: ['default'], location: [defaultLocation], services: [current] });
  const { component, calls } = fixture(fields, { cancelSetting: defaults }, seed);

  assert.deepEqual(component.form.value, { checkboxes: [true, false], location: [staleLocation], services: [stale] });
  component.cancelFilter();
  assert.deepEqual(calls, [['persist', { ...defaults, reset: true }, 'memory']]);
  assert.deepEqual(component.form.value, { checkboxes: [false, true], location: [defaultLocation], services: [current] });
  component.applyFilter(component.form);
  assert.deepEqual(calls.at(-1), ['persist', { ...defaults, reset: false }, 'memory']);
});

test('Reset still empties the work-type form array even when a work-type default is configured', () => {
  const defaults = setting({ workTypes: [option('default')] });
  const seed = setting({ workTypes: [option('old')] });
  const { component, calls } = fixture([makeField('find-work-type', 'workTypes')], { cancelSetting: defaults }, seed);
  assert.deepEqual(component.form.get('workTypes').value, [option('old')]);
  component.cancelFilter();
  assert.deepEqual(component.form.get('workTypes').value, []);
  component.applyFilter(component.form);
  assert.deepEqual(calls.at(-1), ['persist', { ...setting({ workTypes: [] }), reset: false }, 'memory']);
});

test('copyFields may return a replacement FormGroup used for Apply and edits', () => {
  const replacement = new FormGroup({ name: new FormControl('copied') });
  /** @type {FormGroup | undefined} */
  let original;
  const { component, calls } = fixture([makeField('text-input', 'name')], {
    copyFields: form => { original = form; return replacement; },
  });
  assert.ok(original);
  assert.notEqual(original, replacement);
  assert.equal(component.form, replacement);
  component.applyFilter(component.form);
  original.get('name').setValue('original');
  assert.equal(component.submitted, true);
  replacement.get('name').setValue('updated');
  assert.equal(component.submitted, false);
  assert.deepEqual(calls, [['persist', { ...setting({ name: ['copied'] }), reset: false }, 'memory']]);
});

test('conditional fields toggle disabled state, required validators, location reset and radio activation', () => {
  const location = makeField('find-location', 'venue', { enableCondition: 'scope=search', radioSelectionChange: 'scope=search' });
  const person = makeField('find-person', 'person', { showCondition: 'scope=search' });
  const role = makeField('select', 'role', { enableCondition: 'scope=search', disable: true });
  const { component } = fixture([makeField('radio', 'scope'), location, person, role], {}, setting({ scope: ['All'] }));
  assert.equal(component.disabled(role, component.form), true);
  assert.equal(component.disabled(location, component.form), true);
  assert.equal(component.hidden(person, component.form), true);
  assert.equal(component.form.get('person.email').errors, null);
  component.inputChanged(location);
  assert.equal(component.form.get('scope').value, 'search');
  assert.equal(component.disabled(role, component.form), null);
  assert.equal(component.disabled(location, component.form), null);
  assert.equal(component.hidden(person, component.form), false);
  assert.deepEqual(component.form.get('person.email').errors, { required: true });
});

test('location input marks a service missing when none is selected', () => {
  const location = makeField('find-location', 'user-location');
  const { component } = fixture([location]);

  assert.equal(component.isServiceSelected, false);
  component.inputChanged(location);
  assert.equal(component.isServiceSelected, true);
});

test('person input activates the specific-person radio choice', () => {
  const person = makeField('find-person', 'person', {
    enableCondition: 'selectPerson=Specific person',
    radioSelectionChange: 'selectPerson=Specific person',
  });
  const { component } = fixture([
    makeField('radio', 'selectPerson'), person,
  ], {}, setting({ selectPerson: ['All'] }));

  assert.equal(component.form.get('selectPerson').value, 'All');
  component.inputChanged(person);
  assert.equal(component.form.get('selectPerson').value, 'Specific person');
});

test('template condition checks do not emit form changes that clear the submitted state', () => {
  const location = makeField('find-location', 'venue', { enableCondition: 'scope=search' });
  const person = makeField('find-person', 'person', { showCondition: 'scope=search' });
  const { component } = fixture([makeField('radio', 'scope'), location, person], {}, setting({ scope: ['All'] }));

  component.submitted = true;
  for (let i = 0; i < 3; i += 1) {
    component.disabled(location, component.form);
    component.hidden(person, component.form);
  }

  assert.equal(component.submitted, true);
  assert.deepEqual(component.form.get('person.email').errors, null);
});

test('All locations can be applied without a selection and search restores location validation', () => {
  const location = makeField('find-location', 'location', {
    minSelected: 1,
    maxSelected: 1,
    enableCondition: 'selectLocation=search',
  });
  const { component, calls } = fixture([
    makeField('radio', 'selectLocation', { options: [option('location_all'), option('search')] }),
    location,
  ], {}, setting({ selectLocation: ['location_all'], location: [] }));
  const locations = /** @type {FormArray} */ (component.form.get('location'));

  assert.equal(component.disabled(location, component.form), true);
  assert.deepEqual(locations.errors, null);
  assert.equal(locations.valid, true);
  assert.equal(component.form.valid, true);
  component.applyFilter(component.form);
  assert.deepEqual(calls[0][1].fields, setting({ selectLocation: ['location_all'], location: [] }).fields);

  component.form.get('selectLocation').setValue('search');
  assert.equal(component.disabled(location, component.form), null);
  assert.deepEqual(locations.errors, { minlength: true, required: true });
  assert.equal(locations.valid, false);
  assert.equal(component.form.valid, false);

  locations.push(new FormControl({}));
  assert.equal(locations.errors, null);
  assert.equal(locations.valid, true);
  assert.equal(component.form.valid, true);
  locations.push(new FormControl({}));
  assert.deepEqual(locations.errors, { maxLength: true });
  assert.equal(locations.valid, false);
  assert.equal(component.form.valid, false);

  locations.clear();
  component.form.get('selectLocation').setValue('location_all');
  assert.equal(component.disabled(location, component.form), true);
  assert.deepEqual(locations.errors, null);
  assert.equal(locations.valid, true);
  assert.equal(component.form.valid, true);
  component.applyFilter(component.form);
  assert.deepEqual(calls.at(-1)[1].fields, setting({ selectLocation: ['location_all'], location: [] }).fields);
});

test('nested skill checkbox selection maps back to keys and keeps the selected groups', () => {
  const services = makeField('checkbox', 'user-services', { options: [option('A'), option('B')] });
  const skills = makeField('nested-checkbox', 'user-skills', {
    options: [option('1'), option('2')],
    groupOptions: [{ group: 'A', options: [option('1')] }, { group: 'B', options: [option('2')] }],
  });
  const { component, calls } = fixture([services, skills], {}, setting({ 'user-services': ['B'], 'user-skills': ['2'] }));
  assert.deepEqual(component.filteredSkillsByServicesCheckbox, [option('2')]);
  assert.deepEqual(component.form.get('user-skills').value, [true]);
  component.applyFilter(component.form);
  assert.deepEqual(calls[0][1].fields, setting({ 'user-services': ['B'], 'user-skills': ['2'] }).fields);
});

test('skill groups sort by English alphabetic order regardless of letter case', () => {
  const { component } = fixture([]);
  const sorted = component['sortGroupOptions']([
    { group: 'Beta', options: [] },
    { group: 'alpha', options: [] },
  ]);
  assert.deepEqual(sorted.map(group => group.group), ['alpha', 'Beta']);
});

test('known person and task values update only declared controls and the task clear sentinel empties task fields', () => {
  const person = makeField('find-person', 'person');
  const task = makeField('find-task-name', 'task');
  const { component } = fixture([person, task]);
  component.updatePersonControls({ name: 'Alex Example', email: 'alex@example.com', unrelated: 'ignore' }, person);
  assert.equal(component.form.get('person.name').value, 'Alex Example');
  assert.equal(component.form.get('person.unrelated'), null);
  component.updatePersonControls(null, person);
  assert.equal(component.form.get('person.email').value, null);
  component.updateTaskNameControls({ task_type: { task_type_id: 'review', task_type_name: 'Review task' } }, task);
  assert.deepEqual(component.form.get('task').value, { task_type_id: 'review', task_type_name: 'Review task' });
  assert.throws(() => component.updateTaskNameControls(null, task), TypeError);
  assert.throws(() => component.updateTaskNameControls(undefined, task), TypeError);
  component.updateTaskNameControls('null', task);
  assert.deepEqual(component.form.get('task').value, { task_type_id: null, task_type_name: null });
});
