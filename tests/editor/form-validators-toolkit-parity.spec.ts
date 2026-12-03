// Toolkit 64356ad3: form/form-validators.service.spec.ts; public Core model/runner adaptation.
import { FormControl, FormGroup } from '@angular/forms';
import { FormValidatorsService } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { CaseField, FieldType } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { describe, expect, it } from 'vitest';

function field(
  id: string,
  type: FieldType['type'],
  displayContext: CaseField['display_context'],
  options: Partial<FieldType> = {}
): CaseField {
  return Object.assign(new CaseField(), {
    id,
    label: id,
    display_context: displayContext,
    field_type: Object.assign(new FieldType(), { id: type, ...options, type })
  });
}

export const registered = true;

describe('FormValidatorsService Toolkit parity', () => {
  it('should not add REQUIRED validator for OPTIONAL fields', () => {
    const control = new FormControl();
    const result = FormValidatorsService.addValidators(field('id', 'Text', 'OPTIONAL'), control);
    result.updateValueAndValidity();
    expect(result.invalid).toBe(false);
  });

  it('should validate for OPTIONAL fields', () => {
    const control = new FormControl();
    const result = FormValidatorsService.addValidators(field('id', 'Text', 'OPTIONAL'), control);
    result.setValue('testing-optional.valid@test.com');
    result.updateValueAndValidity();
    expect(result.invalid).toBe(false);
  });

  it('should return add REQUIRED validator for MANDATORY fields', () => {
    const control = new FormControl();
    const result = FormValidatorsService.addValidators(field('id', 'Text', 'MANDATORY'), control);
    result.updateValueAndValidity();
    expect(result.invalid).toBe(true);
  });

  (['JudicialUser', 'StaffUser'] as const).forEach(complexTypeId => {
    it(`should not add a required validator to a mandatory ${complexTypeId} complex group`, () => {
      const control = new FormControl();
      const result = FormValidatorsService.addValidators(
        field('id', 'Complex', 'MANDATORY', { id: complexTypeId }), control
      );
      result.updateValueAndValidity();
      expect(result.valid).toBe(true);
    });
  });

  it('should validate text field for MANDATORY with regular expression', () => {
    const control = new FormControl();
    const result = FormValidatorsService.addValidators(
      field('id', 'Text', 'MANDATORY', { regular_expression: '^(Test)$' }), control
    );
    result.setValue('Test');
    result.updateValueAndValidity();
    expect(result.invalid).toBe(false);
    result.setValue(' ');
    result.updateValueAndValidity();
    expect(result.invalid).toBe(true);
    result.setValue(' Invalid  ');
    result.updateValueAndValidity();
    expect(result.invalid).toBe(true);
  });

  it('should validate text field for MANDATORY without regular expression', () => {
    const control = new FormControl();
    const result = FormValidatorsService.addValidators(field('id', 'Text', 'MANDATORY'), control);
    result.setValue('No regular expression, but valid');
    result.updateValueAndValidity();
    expect(result.invalid).toBe(false);
    result.setValue(' ');
    result.updateValueAndValidity();
    expect(result.invalid).toBe(true);
    result.setValue(' This text is valid. ');
    result.updateValueAndValidity();
    expect(result.valid).toBe(true);
    result.setValue('#with Special_character_');
    result.updateValueAndValidity();
    expect(result.invalid).toBe(false);
  });

  it('should validate text field for MANDATORY with min and max', () => {
    const control = new FormControl();
    const result = FormValidatorsService.addValidators(
      field('id', 'Text', 'MANDATORY', { min: 3, max: 9 }), control
    );
    result.setValue('Hi');
    result.updateValueAndValidity();
    expect(result.invalid).toBe(true);
    result.setValue('');
    result.updateValueAndValidity();
    expect(result.invalid).toBe(true);
    result.setValue('Perfect');
    result.updateValueAndValidity();
    expect(result.invalid).toBe(false);
    result.setValue('Max reached');
    result.updateValueAndValidity();
    expect(result.invalid).toBe(true);
  });

  it('should validate text field for MANDATORY with email', () => {
    const control = new FormControl();
    const result = FormValidatorsService.addValidators(field('id', 'Text', 'MANDATORY'), control);
    result.setValue('testing-mandatory.valid@test.com');
    result.updateValueAndValidity();
    expect(result.invalid).toBe(false);
  });

  it('should return add Markdown validator for MANDATORY fields', () => {
    const control = new FormControl();
    const result = FormValidatorsService.addValidators(field('id', 'Text', 'MANDATORY'), control);
    result.setValue('[Test](www.google.com)');
    result.updateValueAndValidity();
    expect(result.valid).toBe(false);
  });

  it('should return add Markdown validator for MANDATORY fields - autolinks', () => {
    const control = new FormControl();
    const result = FormValidatorsService.addValidators(field('id', 'Text', 'MANDATORY'), control);
    result.setValue('<http://www.google.com>');
    result.updateValueAndValidity();
    expect(result.valid).toBe(false);
  });

  it('should return add Markdown validator for MANDATORY fields - bare www autolinks', () => {
    const control = new FormControl();
    const result = FormValidatorsService.addValidators(field('id', 'Text', 'MANDATORY'), control);
    result.setValue('<www.google.com>');
    result.updateValueAndValidity();
    expect(result.valid).toBe(false);
  });

  it('should return add Markdown validator for MANDATORY fields - inline multi brackets', () => {
    const control = new FormControl();
    const result = FormValidatorsService.addValidators(field('id', 'Text', 'MANDATORY'), control);
    result.setValue('[[Test]](www.google.com)');
    result.updateValueAndValidity();
    expect(result.valid).toBe(false);
    result.setValue('[[[[[[Test]]]]]](www.google.com)');
    result.updateValueAndValidity();
    expect(result.valid).toBe(false);
  });

  it('should return add Markdown validator for MANDATORY fields - reference box pattern', () => {
    const control = new FormControl();
    const result = FormValidatorsService.addValidators(field('id', 'Text', 'MANDATORY'), control);
    result.setValue('[Test][url]');
    result.updateValueAndValidity();
    expect(result.valid).toBe(false);
  });

  it('should return add Markdown validator for MANDATORY fields - reference url pattern', () => {
    const control = new FormControl();
    const result = FormValidatorsService.addValidators(field('id', 'Text', 'MANDATORY'), control);
    result.setValue('[Test]: //www.google.com');
    result.updateValueAndValidity();
    expect(result.valid).toBe(false);
  });

  it('should return add Markdown validator for MANDATORY fields - reference url pattern with multi brackets', () => {
    const control = new FormControl();
    const result = FormValidatorsService.addValidators(field('id', 'Text', 'MANDATORY'), control);
    result.setValue('abc[[Test]]: //www.google.com');
    result.updateValueAndValidity();
    expect(result.valid).toBe(false);
  });

  it('should return add Markdown validator for MANDATORY fields - reference url pattern with title', () => {
    const control = new FormControl();
    const result = FormValidatorsService.addValidators(field('id', 'Text', 'MANDATORY'), control);
    result.setValue('[Test]://www.google.com[title]');
    result.updateValueAndValidity();
    expect(result.valid).toBe(false);
  });

  it('should return add Markdown validator for OPTIONAL fields', () => {
    const control = new FormControl();
    const result = FormValidatorsService.addValidators(field('id', 'Text', 'OPTIONAL'), control);
    result.setValue('[Test](www.google.com)');
    result.updateValueAndValidity();
    expect(result.valid).toBe(false);
  });

  it('should return add Markdown validator for OPTIONAL fields - TextArea', () => {
    const control = new FormControl();
    const result = FormValidatorsService.addValidators(field('id', 'TextArea', 'OPTIONAL'), control);
    result.setValue('[Test](www.google.com)');
    result.updateValueAndValidity();
    expect(result.valid).toBe(false);
  });

  it('should return add Markdown validator for OPTIONAL fields - RichTextArea', () => {
    const control = new FormControl();
    const result = FormValidatorsService.addValidators(field('id', 'RichTextArea', 'OPTIONAL'), control);
    result.setValue('<a href="https://www.google.com">Google</a>');
    result.updateValueAndValidity();
    expect(result.valid).toBe(false);
  });

  it('should allow legal placeholders followed by slash-separated alternatives in RichTextArea fields', () => {
    const control = new FormControl();
    const result = FormValidatorsService.addValidators(field('id', 'RichTextArea', 'OPTIONAL'), control);
    result.setValue('<p>the child[ren] [was] / [were] present and the child[ren] [is] / [are] protected</p>');
    result.updateValueAndValidity();
    expect(result.hasError('markDownPattern')).toBe(false);
  });

  it('should allow bracketed legal text separated by whitespace in RichTextArea fields', () => {
    const control = new FormControl();
    const result = FormValidatorsService.addValidators(field('id', 'RichTextArea', 'OPTIONAL'), control);
    result.setValue('<p>[test] [hello]</p>');
    result.updateValueAndValidity();
    expect(result.hasError('markDownPattern')).toBe(false);
  });

  it('should continue to reject adjacent Markdown reference syntax in RichTextArea fields', () => {
    const control = new FormControl();
    const result = FormValidatorsService.addValidators(field('id', 'RichTextArea', 'OPTIONAL'), control);
    result.setValue('<p>[test][hello]</p>');
    result.updateValueAndValidity();
    expect(result.hasError('markDownPattern')).toBe(true);
  });

  it('should return add Markdown validator for MANDATORY fields - TextArea', () => {
    const control = new FormControl();
    const result = FormValidatorsService.addValidators(field('id', 'TextArea', 'MANDATORY'), control);
    result.setValue('[Test](www.google.com)');
    result.updateValueAndValidity();
    expect(result.valid).toBe(false);
  });

  it('should return add Markdown validator for MANDATORY fields - RichTextArea', () => {
    const control = new FormControl();
    const result = FormValidatorsService.addValidators(field('id', 'RichTextArea', 'MANDATORY'), control);
    result.setValue('<a href="https://www.google.com">Google</a>');
    result.updateValueAndValidity();
    expect(result.valid).toBe(false);
  });

  it('should add Markdown validator for the specified control path', () => {
    const form = new FormGroup({ summary: new FormControl(), description: new FormControl() });
    const result = new FormValidatorsService().addMarkDownValidators(form, 'summary');
    result.setValue('[Test](www.google.com)');
    result.updateValueAndValidity();
    expect(result.valid).toBe(false);
  });

  it.each(['Date', 'MoneyGBP', 'Label'] as const)(
    'leaves mandatory %s fields to their type-specific validator', type => {
      const control = new FormControl();
      const result = FormValidatorsService.addValidators(field('id', type, 'MANDATORY'), control);
      result.updateValueAndValidity();
      expect(result).toBe(control);
      expect(result.valid).toBe(true);
    }
  );

  it('still requires a generic mandatory Complex field', () => {
    const control = new FormControl();
    const result = FormValidatorsService.addValidators(
      field('id', 'Complex', 'MANDATORY', { id: 'Person' }), control
    );
    result.updateValueAndValidity();
    expect(result.valid).toBe(false);
  });
});
