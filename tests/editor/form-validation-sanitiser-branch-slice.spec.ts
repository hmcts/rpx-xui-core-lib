import { FormControl, FormGroup } from '@angular/forms';
import { FormValidatorsService } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { CaseField, FieldType } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { FieldTypeSanitiser } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { describe, expect, it } from 'vitest';

export const registered = true;

function caseField(id: string, fieldType: Partial<FieldType>, displayContext = 'OPTIONAL'): CaseField {
  return Object.assign(new CaseField(), {
    id, display_context: displayContext, field_type: Object.assign(new FieldType(), fieldType)
  });
}

describe('Editor form validation contracts', () => {
  it('enforces mandatory text pattern and length bounds alongside the existing validator', () => {
    const field = caseField('reference', { type: 'Text', regular_expression: '[A-Z]+', min: 2, max: 4 }, 'MANDATORY');
    const control = new FormControl('', current => current.value === 'VOID' ? { reservedCode: true } : null);

    FormValidatorsService.addValidators(field, control);
    control.updateValueAndValidity();
    expect(control.errors).toEqual({ required: true });

    for (const [value, expected] of [
      ['A', { minlength: { requiredLength: 2, actualLength: 1 } }],
      ['ABCDE', { maxlength: { requiredLength: 4, actualLength: 5 } }],
      ['abc', { pattern: { requiredPattern: '^[A-Z]+$', actualValue: 'abc' } }],
      ['VOID', { reservedCode: true }],
      ['AB', null],
      ['ABCD', null]
    ] as const) {
      control.setValue(value);
      expect(control.errors, value).toEqual(expected);
    }
  });

  it('validates existing nested event notes when the optional summary field is absent', () => {
    const description = new FormControl('[Listing](https://example.test/listing)');
    const form = new FormGroup({ event: new FormGroup({ description }) });
    const service = new FormValidatorsService();

    expect(service.addMarkDownValidators(form, 'event.summary')).toBeNull();
    expect(service.addMarkDownValidators(form, 'event.description')).toBe(description);
    expect(description.errors).toEqual({ markDownPattern: {} });

    description.setValue('See [Listing] for the hearing date.');
    expect(description.errors).toBeNull();
  });

  it('validates www autolinks with literal separators and handles long unfinished text', () => {
    const validate = FormValidatorsService.markDownPatternValidator();
    // Check both separators before the long input so a regression fails without hanging Chromium.
    for (const input of ['<wwwxexample.com>', '<www.examplexcom>']) {
      expect(validate(new FormControl(input)), input).toBeNull();
    }
    for (const input of ['<www.example.com>', '<WWW.example.co.uk/path?q=1>']) {
      expect(validate(new FormControl(input)), input).toEqual({ markDownPattern: {} });
    }
    expect(validate(new FormControl('<www.' + 'a'.repeat(8000) + '!'))).toBeNull();
  });

  it('accepts balanced bracket prose without a Markdown link destination', () => {
    const validate = FormValidatorsService.markDownPatternValidator();
    for (const text of ['See [[Annex A]] attached', '[[1]]', '[[a]] no paren', '[[listing]] (ordinary prose)', '[[unbalanced]]]: //www.example.test']) {
      expect(validate(new FormControl(text)), text).toBeNull();
    }
    expect(validate(new FormControl('[[listing]](https://example.test)'))).toEqual({ markDownPattern: {} });
  });

  it('rejects link reference definitions and balanced multi-bracket links in plain text fields', () => {
    const validate = FormValidatorsService.markDownPatternValidator();

    for (const input of [
      '[listing]: https://example.test/listing',
      '[listing]: https://example.test/listing "Listing"',
      "[listing]: https://example.test/listing 'Listing'",
      '[listing]: https://example.test/listing (Listing)',
      'See [[listing]](https://example.test/listing) for the date.'
    ]) {
      expect(validate(new FormControl(input)), input).toEqual({ markDownPattern: {} });
    }
    expect(validate(new FormControl('See [Listing] and [Directions] for the details.'))).toBeNull();
  });
});

describe('Editor dynamic list submission contracts', () => {
  it('restores choices from nested case data without replacing hidden or absent field options', () => {
    const choices = caseField('choices', { type: 'DynamicMultiSelectList' });
    const hidden = caseField('hiddenChoice', { type: 'DynamicList' }, 'HIDDEN');
    const hiddenOptions = [{ code: 'saved', label: 'Saved hidden choice' }];
    hidden.list_items = hiddenOptions;
    const unusedChoice = caseField('unusedChoice', { type: 'DynamicRadioList' });
    const unusedOptions = [{ code: 'unused', label: 'Original unused choice' }];
    unusedChoice.list_items = unusedOptions;
    const preferences = caseField('preferences', { type: 'Complex', complex_fields: [choices, hidden] });
    const unused = caseField('unused', { type: 'Complex', complex_fields: [unusedChoice] });
    const contact = caseField('contact', { type: 'Complex', complex_fields: [preferences, unused] });
    const person = caseField('person', { type: 'Complex', complex_fields: [contact] });
    const postal = { code: 'p', label: 'Post' };
    const email = { code: 'e', label: 'Email' };
    const options = [postal, email];
    person.value = {
      contact: {
        preferences: {
          choices: { list_items: options },
          hiddenChoice: { list_items: [{ code: 'returned', label: 'Returned hidden choice' }] }
        }
      }
    };
    const payload = { person: { contact: { preferences: { choices: [{ code: 'e' }, { code: 'p' }] } }, name: 'Party name' } };

    new FieldTypeSanitiser().sanitiseLists([person], payload);

    expect(payload).toEqual({
      person: { contact: { preferences: { choices: { value: options, list_items: options } } }, name: 'Party name' }
    });
    expect(hidden.list_items).toEqual(hiddenOptions);
    expect(unusedChoice.list_items).toEqual(unusedOptions);
  });

  it('keeps empty collections and already serialised selections while converting new row choices', () => {
    const choices = caseField('choices', { type: 'DynamicMultiSelectList' });
    const postal = { code: 'p', label: 'Post' };
    const email = { code: 'e', label: 'Email' };
    const options = [postal, email];
    choices.list_items = options;
    const rowType = Object.assign(new FieldType(), { type: 'Complex', complex_fields: [choices] });
    const empty = caseField('emptyContacts', { type: 'Collection', collection_field_type: rowType });
    const contacts = caseField('contacts', { type: 'Collection', collection_field_type: rowType });
    const payload: Record<string, unknown> = {
      emptyContacts: null,
      contacts: [
        { id: 'existing', value: { choices: { value: [email], list_items: options } } },
        { id: 'new', value: { choices: [{ code: 'p' }] } }
      ]
    };

    new FieldTypeSanitiser().sanitiseLists([empty, contacts], payload);

    expect(payload).toEqual({
      emptyContacts: null,
      contacts: [
        { id: 'existing', value: { choices: { value: [email], list_items: options } } },
        { id: 'new', value: { choices: { value: [postal], list_items: options } } }
      ]
    });
  });
});
