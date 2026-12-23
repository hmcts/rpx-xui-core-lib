import '@angular/compiler';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FormControl, FormGroup } from '@angular/forms';
import { GovUkRadioComponent } from '@hmcts/rpx-xui-core-lib/ui/gov-radio';
import { GovUkCheckboxesComponent } from '@hmcts/rpx-xui-core-lib/ui/gov-checkboxes';
import { GovUkTextareaComponent } from '@hmcts/rpx-xui-core-lib/ui/gov-textarea';
import { GovUkFileUploadComponent } from '@hmcts/rpx-xui-core-lib/ui/gov-file-upload';

function withComponent(Component, run) {
  const marks = { count: 0 };
  const changeDetector = /** @type {import('@angular/core').ChangeDetectorRef} */ (/** @type {unknown} */ ({ markForCheck() { marks.count += 1; } }));
  return run(new Component(changeDetector), marks);
}

test('radio preserves caller configuration identity and focus/class initialization', () => {
  withComponent(GovUkRadioComponent, radio => {
    const config = { id: 'original', value: 'yes', focusOn: 'preferred', classes: 'extra' };
    radio.group = new FormGroup({ original: new FormControl('') });
    radio.config = config;
    radio.ngOnInit();
    assert.equal(radio.config, config);
    assert.equal(config.id, 'preferred');
    assert.equal(config.classes, 'extra govuk-radios__label');
  });
});

test('checkbox and radio subscriptions follow a replacement form group', () => {
  for (const Component of [GovUkCheckboxesComponent, GovUkRadioComponent]) {
    assert.doesNotThrow(() => new Component());
    withComponent(Component, (component, marks) => {
      component.config = { id: 'choice', name: 'choice', value: 'yes' };
      if (Component === GovUkCheckboxesComponent) component.items = [{ id: 'yes', value: 'yes', label: 'Yes' }];
      const original = new FormGroup({ choice: new FormControl('') });
      component.group = original;
      component.ngOnInit();
      original.controls.choice.setValue('before');
      assert.ok(marks.count > 0, 'Original group updates the view');
      const replacement = new FormGroup({ choice: new FormControl('') });
      component.group = replacement;
      component.ngOnChanges({ group: {} });
      const previousMarks = marks.count;
      original.controls.choice.setValue('stale');
      assert.equal(marks.count, previousMarks, 'Old group no longer updates the view');
      replacement.controls.choice.setValue('fresh');
      assert.ok(marks.count > previousMarks, 'Replacement group updates the view');
    });
  }
});

test('checkbox columns and selection preserve legacy order without mutating the prior value', () => {
  withComponent(GovUkCheckboxesComponent, checkbox => {
    checkbox.config = { id: 'choices', name: 'choices', rows: 2 };
    checkbox.items = ['a', 'b', 'c'].map(value => ({ id: value, value, label: value }));
    const original = ['a'];
    checkbox.group = new FormGroup({ choices: new FormControl(original) });
    checkbox.ngOnInit();
    assert.deepEqual(checkbox.columns.map(column => column.map(item => item.value)), [['a', 'b'], ['c']]);
    checkbox.onChecked(true, 'b');
    assert.deepEqual(original, ['a']);
    assert.deepEqual(checkbox.group.value.choices, ['a', 'b']);
    checkbox.onChecked(false, 'a');
    assert.deepEqual(checkbox.group.value.choices, ['b']);
    assert.equal(checkbox.isChecked('b'), true);
    assert.equal(checkbox.isChecked('a'), false);
    for (const empty of [null, undefined, false, 0, '']) {
      checkbox.group.controls.choices.setValue(empty);
      assert.equal(checkbox.isChecked('a'), empty);
    }
    checkbox.group.controls.choices.setValue([]);
    assert.equal(checkbox.isChecked('a'), false);
  });
});

test('textarea and file upload preserve configured hint and error descriptions', () => {
  for (const Component of [GovUkTextareaComponent, GovUkFileUploadComponent]) {
    const component = new Component();
    component.config = { id: 'details', hint: 'Help' };
    assert.equal(component.setDescribedBy(), 'details-hint');
    component.errorMessage = { isInvalid: true, messages: ['Required'] };
    assert.equal(component.setDescribedBy(), 'details-hint details-error');
    component.errorMessage = { isInvalid: true, messages: [] };
    assert.equal(component.setDescribedBy(), 'details-hint');
  }
});

test('file upload retains legacy label sizing and reload default', () => {
  const upload = new GovUkFileUploadComponent();
  upload.config = { id: 'document', classes: 'caller' };
  assert.equal(upload.reloadInput, true);
  upload.ngOnInit();
  assert.equal(upload.config.classes, 'govuk-label--m');
});
