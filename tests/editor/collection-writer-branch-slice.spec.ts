import { FormArray, FormControl, FormGroup } from '@angular/forms';
import { ChangeDetectorRef, ElementRef, QueryList } from '@angular/core';
import { describe, expect, it, vi } from 'vitest';
import { WriteCollectionFieldComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/collection/write-collection-field.component';
import { Profile } from '../../projects/core-lib/case/editor-source/lib/shared/domain/profile/profile.model';
import { ProfileNotifier } from '../../projects/core-lib/case/editor-source/lib/shared/services/profile/profile.notifier';

export const registered = true;

type Dependencies = ConstructorParameters<typeof WriteCollectionFieldComponent>;
type CaseField = WriteCollectionFieldComponent['caseField'];

function createComponent(fieldType: 'Text' | 'Complex' | 'DynamicRadioList' = 'Text') {
  const component = new WriteCollectionFieldComponent(
    {} as Dependencies[0],
    {} as ProfileNotifier,
    { detectChanges: vi.fn(), markForCheck: vi.fn() } as unknown as ChangeDetectorRef
  );
  (component as unknown as { items: QueryList<ElementRef> }).items = new QueryList<ElementRef>();
  component.caseField = {
    id: 'items',
    label: 'Item',
    display_context: 'OPTIONAL',
    display_context_parameter: 'COLLECTION(allowDelete,allowInsert)',
    acls: [],
    field_type: { type: 'Collection', collection_field_type: { id: fieldType, type: fieldType } },
    value: []
  } as unknown as CaseField;
  component.formArray = new FormArray([]) as WriteCollectionFieldComponent['formArray'];
  component.formArray.caseField = component.caseField;
  component.profile = { user: { idam: { id: 'user-1', email: '', forename: '', surname: '', roles: [] } } } as Profile;
  return component;
}

describe('Collection writer branch contracts', () => {
  it('reuses existing simple controls without replacing their values or identity', () => {
    const component = createComponent();
    const value = new FormControl('already entered');
    const id = new FormControl('persisted-id');
    const group = new FormGroup({ value, id });
    component.formArray.push(group);

    component.buildCaseField({ value: 'server value', id: 'new-id' }, 0);

    expect(component.formArray.at(0)).toBe(group);
    expect(group.get('value')).toBe(value);
    expect(group.get('id')).toBe(id);
    expect(group.value).toEqual({ value: 'already entered', id: 'persisted-id' });
  });

  it('keeps an existing nested complex value group intact', () => {
    const component = createComponent('Complex');
    const name = new FormControl('Morgan');
    const nestedValue = new FormGroup({ name });
    const group = new FormGroup({ value: nestedValue, id: new FormControl('case-id') });
    component.formArray.push(group);

    component.buildCaseField({ value: { name: 'replacement' }, id: 'replacement-id' }, 0);

    expect(component.formArray.at(0)).toBe(group);
    expect(group.get('value')).toBe(nestedValue);
    expect(nestedValue.get('name')).toBe(name);
    expect(nestedValue.value).toEqual({ name: 'Morgan' });
  });

  it('recognises a populated collection only inside a search filter', () => {
    const component = createComponent();
    expect(component.isSearchFilter()).toBe(false);
    component.isInSearchBlock = true;
    expect(component.isSearchFilter()).toBe(false);
    component.collItems.push({
      uid: 'row-1', caseField: component.caseField, item: { value: 'x' },
      prefix: 'items_0_', index: 0, container: new FormGroup({})
    });

    expect(component.isSearchFilter()).toBe(true);
  });

  it('increments a dynamic option id when adding an item without DOM focus', () => {
    const component = createComponent('DynamicRadioList');
    component.caseField.value = [{ id: 'option-1', value: 'First' }];
    component.buildCaseField(component.caseField.value[0], 0);
    component.addItem(false);

    expect(component.caseField.value).toEqual([
      { id: 'option-1', value: 'First' }, { id: 'option-2', value: 'First' }
    ]);
    expect(component.formArray.length).toBe(2);
    expect(component.formArray.at(1).get('id')?.value).toBe('option-2');
  });

  it('safely leaves focus unchanged when a scroll target is not mounted', () => {
    const component = createComponent();
    const getElementById = vi.spyOn(document, 'getElementById').mockReturnValue(null);
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    try {
      component.caseField.value = [{ value: 'First' }];
      component.buildCaseField(component.caseField.value[0], 0);
      component.addItem(true);

      expect(component.caseField.value).toEqual([{ value: 'First' }, { value: null }]);
      expect(component.formArray.length).toBe(2);
      expect(getElementById).toHaveBeenCalledWith('items_1_1_collection');
      expect(scroll).not.toHaveBeenCalled();
    } finally {
      getElementById.mockRestore();
      scroll.mockRestore();
    }
  });

  it('focuses the first non-radio control in the last collection item', () => {
    const component = createComponent();
    const earlierRoot = document.createElement('div');
    const earlierText = document.createElement('input');
    earlierText.type = 'text';
    earlierText.className = 'form-control';
    earlierRoot.append(earlierText);

    const lastRoot = document.createElement('div');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.className = 'form-control';
    const text = document.createElement('input');
    text.type = 'text';
    text.className = 'form-control';
    lastRoot.append(radio, text);
    document.body.append(earlierRoot, lastRoot);
    (component as unknown as { items: QueryList<ElementRef> }).items.reset([
      new ElementRef(earlierRoot), new ElementRef(lastRoot)
    ]);

    try {
      (component as unknown as { focusLastItem: () => void }).focusLastItem();
      expect(document.activeElement).toBe(text);
    } finally {
      earlierRoot.remove();
      lastRoot.remove();
    }
  });

  it('focuses an earlier non-input control before a later input', () => {
    const component = createComponent();
    const root = document.createElement('div');
    const select = document.createElement('select');
    select.className = 'form-control';
    const text = document.createElement('input');
    text.type = 'text';
    text.className = 'form-control';
    root.append(select, text);
    document.body.appendChild(root);
    (component as unknown as { items: QueryList<ElementRef> }).items.reset([new ElementRef(root)]);

    try {
      (component as unknown as { focusLastItem: () => void }).focusLastItem();
      expect(document.activeElement).toBe(select);
    } finally {
      root.remove();
    }
  });

  it('does not throw when focus is requested without collection items', () => {
    const component = createComponent();

    expect(() => (component as unknown as { focusLastItem: () => void }).focusLastItem()).not.toThrow();
  });

  it('does not throw when collection permissions have no COLLECTION parameter', () => {
    const component = createComponent();
    component.caseField.display_context_parameter = '#TABLE(Name)';

    expect(() => component.getCollectionPermission(component.caseField, 'allowInsert')).not.toThrow();
    expect(component.getCollectionPermission(component.caseField, 'allowInsert')).toBe(false);
    expect(component.getCollectionPermission(component.caseField, 'allowDelete')).toBe(false);
  });

  it('still reads permissions from a COLLECTION parameter after unrelated parameters', () => {
    const component = createComponent();
    component.caseField.display_context_parameter = '#TABLE(Name)#COLLECTION(allowInsert)';

    expect(component.getCollectionPermission(component.caseField, 'allowInsert')).toBe(true);
    expect(component.getCollectionPermission(component.caseField, 'allowDelete')).toBe(false);
  });

  it('targets the real input when a Date or DateTime collection uses the formatted picker', () => {
    const component = createComponent();
    const prefix = 'section_items_0_';

    for (const type of ['Date', 'DateTime']) {
      const field = { id: 'value', field_type: { type }, dateTimeEntryFormat: 'DD/MM/YYYY' } as unknown as CaseField;
      expect(component.collectionItemLabelTargetId(field, prefix)).toBe(`${prefix}value-input`);
    }
  });

  it('leaves choice groups to their row fieldset legend instead of labelling a non-input wrapper', () => {
    const component = createComponent();
    const prefix = 'section_items_0_';

    for (const type of ['YesOrNo', 'FixedRadioList', 'DynamicRadioList', 'MultiSelectList', 'DynamicMultiSelectList', 'Complex']) {
      const field = { id: 'value', field_type: { type } } as unknown as CaseField;
      expect(component.collectionItemLabelTargetId(field, prefix)).toBeNull();
    }
  });

});
