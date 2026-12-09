import '@angular/compiler';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FormControl, FormGroup } from '@angular/forms';
import { GovUkDateComponent } from '@hmcts/rpx-xui-core-lib/ui/gov-date';

function createDate({ day = '', month = '', year = '', optional = false } = {}) {
  const form = new FormGroup({
    date_day: new FormControl(day),
    date_month: new FormControl(month),
    date_year: new FormControl(year)
  });
  const component = new GovUkDateComponent();
  component.config = { id: 'date' };
  component.isOptional = optional;
  component.formGroup = form;
  component.ngOnInit();
  form.controls.date_day.updateValueAndValidity();
  return { component, form, day: form.controls.date_day, month: form.controls.date_month, year: form.controls.date_year };
}

test('date revalidates on month and year changes and stops after destruction', () => {
  const day = new FormControl('29');
  const month = new FormControl('2');
  const year = new FormControl('2024');
  const form = new FormGroup({ date_day: day, date_month: month, date_year: year });
  const component = new GovUkDateComponent();
  component.config = { id: 'date' };
  component.formGroup = form;
  const createValidator = component.DateValidator.bind(component);
  let validationCount = 0;
  component.DateValidator = () => {
    const validator = createValidator();
    return control => {
      validationCount += 1;
      return validator(control);
    };
  };
  component.ngOnInit();

  year.setValue('2023');
  assert.deepEqual(day.errors, { dateComponent: true });
  assert.equal(form.status, 'INVALID');
  month.setValue('3');
  assert.equal(day.errors, null);
  assert.equal(form.status, 'VALID');

  assert.equal(validationCount, 2);
  component.ngOnDestroy();
  year.setValue('2024');
  month.setValue('2');
  year.setValue('2023');
  assert.equal(day.errors, null, 'destroyed component must no longer revalidate the day');
  assert.equal(validationCount, 2, 'destroyed component must no longer invoke the day validator');
});

test('date preserves legacy required and optional empty-value validation', () => {
  const cases = [
    { day: '01', month: '01', year: '2021', optional: false, valid: true },
    { day: '01', month: '13', year: '2021', optional: false, valid: false },
    { day: '1.', month: '13', year: '2021', optional: false, valid: false },
    { day: '', month: '01', year: '2021', optional: false, valid: false },
    { day: '01', month: null, year: '2021', optional: false, valid: false },
    { day: '01', month: '01', year: null, optional: false, valid: false },
    { day: null, month: undefined, year: '', optional: true, valid: true },
    { day: '', month: null, year: '', optional: true, valid: true },
    { day: '', month: '', year: '', optional: true, valid: true },
    { day: null, month: undefined, year: '2021', optional: true, valid: false }
  ];
  for (const { day, month, year, optional, valid } of cases) {
    const initial = optional ? { optional } : { day: '01', month: '01', year: '2021' };
    const { component, form, day: dayControl, month: monthControl, year: yearControl } = createDate(initial);
    try {
      assert.equal(form.status, 'VALID');
      dayControl.setValue(day);
      monthControl.setValue(month);
      yearControl.setValue(year);
      const input = JSON.stringify({ day, month, year, optional });
      assert.equal(form.status, valid ? 'VALID' : 'INVALID', input);
      assert.deepEqual(dayControl.errors, valid ? null : { dateComponent: true }, input);
    } finally {
      component.ngOnDestroy();
    }
  }
});

test('GovUkDate revalidates leap days across alternating year and month edits', () => {
  const { component, form, day, month, year } = createDate({ day: '29', month: '02', year: '2024' });
  assert.equal(form.valid, true);

  year.setValue('2023');
  assert.deepEqual(day.errors, { dateComponent: true });
  assert.equal(form.valid, false);
  year.setValue('2024');
  assert.equal(day.errors, null);
  assert.equal(form.valid, true);

  month.setValue('03');
  assert.equal(form.valid, true);
  year.setValue('2023');
  assert.equal(form.valid, true);
  month.setValue('02');
  assert.deepEqual(day.errors, { dateComponent: true });
  assert.equal(form.valid, false);
  year.setValue('2024');
  assert.equal(day.errors, null);
  assert.equal(form.valid, true);
  component.ngOnDestroy();
});

test('GovUkDate validates complete entry and keeps partial required dates invalid', () => {
  const { component, form, day, month, year } = createDate();
  day.setValue('29');
  assert.equal(form.valid, false);
  month.setValue('02');
  assert.deepEqual(day.errors, { dateComponent: true });
  assert.equal(form.valid, false);
  year.setValue('2024');

  assert.equal(day.errors, null);
  assert.equal(form.valid, true);
  assert.deepEqual(form.getRawValue(), { date_day: '29', date_month: '02', date_year: '2024' });
  component.ngOnDestroy();
});

test('GovUkDate revalidates values seeded before initialization after sibling edits', () => {
  const form = new FormGroup({
    date_day: new FormControl(''),
    date_month: new FormControl(''),
    date_year: new FormControl('')
  });
  form.setValue({ date_day: '29', date_month: '02', date_year: '2024' });
  const component = new GovUkDateComponent();
  component.config = { id: 'date' };
  component.formGroup = form;
  component.ngOnInit();
  form.controls.date_day.updateValueAndValidity();
  const { date_day: day, date_month: month, date_year: year } = form.controls;
  assert.equal(form.valid, true);

  year.setValue('2023');
  assert.deepEqual(day.errors, { dateComponent: true });
  assert.equal(form.valid, false);
  month.setValue('03');
  assert.equal(day.errors, null);
  assert.equal(form.valid, true);
  assert.deepEqual(form.getRawValue(), { date_day: '29', date_month: '03', date_year: '2023' });
  component.ngOnDestroy();
});

test('GovUkDate direct day corrections revalidate without sibling edits', () => {
  const { component, form, day, month, year } = createDate();
  year.setValue('2024');
  month.setValue('02');
  day.setValue('31');
  assert.deepEqual(day.errors, { dateComponent: true });
  assert.equal(form.status, 'INVALID');

  day.setValue('29');
  assert.equal(day.errors, null);
  assert.equal(form.status, 'VALID');
  day.setValue('30');
  assert.deepEqual(day.errors, { dateComponent: true });
  assert.equal(form.status, 'INVALID');
  component.ngOnDestroy();
});

test('GovUkDate optional fields regain validity after clearing day, month and year', () => {
  const { component, form, day, month, year } = createDate({ optional: true });
  year.setValue('2024');
  month.setValue('11');
  day.setValue('12');
  assert.equal(form.status, 'VALID');

  day.setValue('');
  assert.equal(form.status, 'INVALID');
  month.setValue('');
  assert.equal(form.status, 'INVALID');
  year.setValue('');
  assert.equal(day.errors, null);
  assert.equal(form.status, 'VALID');
  assert.deepEqual(form.getRawValue(), { date_day: '', date_month: '', date_year: '' });
  component.ngOnDestroy();
});

test('GovUkDate month edits emit parent status and value changes without day value events', () => {
  const { component, form, day, month } = createDate({ day: '31', month: '01', year: '2024' });
  const dayValues = [];
  const statuses = [];
  const parentValues = [];
  const daySubscription = day.valueChanges.subscribe(value => dayValues.push(value));
  const statusSubscription = form.statusChanges.subscribe(status => statuses.push(status));
  const parentSubscription = form.valueChanges.subscribe(value => parentValues.push(value));

  month.setValue('02');
  assert.equal(form.status, 'INVALID');
  month.setValue('01');
  assert.equal(form.status, 'VALID');

  assert.deepEqual(dayValues, []);
  assert.deepEqual(statuses, ['INVALID', 'VALID']);
  assert.deepEqual(parentValues, [
    { date_day: '31', date_month: '02', date_year: '2024' },
    { date_day: '31', date_month: '01', date_year: '2024' }
  ]);
  assert.deepEqual(form.getRawValue(), { date_day: '31', date_month: '01', date_year: '2024' });
  daySubscription.unsubscribe();
  statusSubscription.unsubscribe();
  parentSubscription.unsubscribe();
  component.ngOnDestroy();
});

test('GovUkDate month onlySelf edits remain local until the parent is updated', () => {
  const { component, form, day, month } = createDate({ day: '31', month: '01', year: '2024' });
  const statuses = [];
  const parentValues = [];
  const statusSubscription = form.statusChanges.subscribe(status => statuses.push(status));
  const parentSubscription = form.valueChanges.subscribe(value => parentValues.push(value));

  month.setValue('02', { onlySelf: true });

  assert.deepEqual(day.errors, { dateComponent: true });
  assert.equal(day.valid, false);
  assert.equal(form.status, 'VALID');
  assert.deepEqual(form.value, { date_day: '31', date_month: '01', date_year: '2024' });
  assert.deepEqual(form.getRawValue(), { date_day: '31', date_month: '02', date_year: '2024' });
  assert.deepEqual(statuses, []);
  assert.deepEqual(parentValues, []);

  form.updateValueAndValidity();

  assert.equal(form.status, 'INVALID');
  assert.deepEqual(form.value, { date_day: '31', date_month: '02', date_year: '2024' });
  assert.deepEqual(statuses, ['INVALID']);
  assert.deepEqual(parentValues, [{ date_day: '31', date_month: '02', date_year: '2024' }]);
  statusSubscription.unsubscribe();
  parentSubscription.unsubscribe();
  component.ngOnDestroy();
});

test('GovUkDate year onlySelf edits remain local until the parent is updated', () => {
  const { component, form, day, year } = createDate({ day: '29', month: '02', year: '2024' });
  const statuses = [];
  const parentValues = [];
  const statusSubscription = form.statusChanges.subscribe(status => statuses.push(status));
  const parentSubscription = form.valueChanges.subscribe(value => parentValues.push(value));

  year.setValue('2023', { onlySelf: true });

  assert.deepEqual(day.errors, { dateComponent: true });
  assert.equal(day.valid, false);
  assert.equal(form.status, 'VALID');
  assert.deepEqual(form.value, { date_day: '29', date_month: '02', date_year: '2024' });
  assert.deepEqual(form.getRawValue(), { date_day: '29', date_month: '02', date_year: '2023' });
  assert.deepEqual(statuses, []);
  assert.deepEqual(parentValues, []);

  form.updateValueAndValidity();

  assert.equal(form.status, 'INVALID');
  assert.deepEqual(form.value, { date_day: '29', date_month: '02', date_year: '2023' });
  assert.deepEqual(statuses, ['INVALID']);
  assert.deepEqual(parentValues, [{ date_day: '29', date_month: '02', date_year: '2023' }]);
  statusSubscription.unsubscribe();
  parentSubscription.unsubscribe();
  component.ngOnDestroy();
});
