import { describe, expect, it } from 'vitest';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseFieldService } from '../../projects/core-lib/case/editor-source/lib/shared/services/case-fields/case-field.service';

export const registered = true;

describe('Case field predicates migration contract', () => {
  const service = new CaseFieldService();

  it('returns false when field or display context is absent', () => {
    const predicates = [service.isOptional, service.isReadOnly, service.isMandatory];
    for (const predicate of predicates) {
      expect(predicate.call(service, null as unknown as CaseField)).toBe(false);
      expect(predicate.call(service, new CaseField())).toBe(false);
      expect(predicate.call(service, Object.assign(new CaseField(), { display_context: '' }))).toBe(false);
    }
  });

  it('matches each display context without case sensitivity', () => {
    expect(service.isOptional(Object.assign(new CaseField(), { display_context: 'OPTIONAL' }))).toBe(true);
    expect(service.isOptional(Object.assign(new CaseField(), { display_context: 'optional' }))).toBe(true);
    expect(service.isReadOnly(Object.assign(new CaseField(), { display_context: 'READONLY' }))).toBe(true);
    expect(service.isReadOnly(Object.assign(new CaseField(), { display_context: 'readonly' }))).toBe(true);
    expect(service.isMandatory(Object.assign(new CaseField(), { display_context: 'MANDATORY' }))).toBe(true);
    expect(service.isMandatory(Object.assign(new CaseField(), { display_context: 'mandatory' }))).toBe(true);
  });

  it('does not match a field against a different display context', () => {
    const field = Object.assign(new CaseField(), { display_context: 'MANDATORY' });
    expect(service.isOptional(field)).toBe(false);
    expect(service.isReadOnly(field)).toBe(false);
  });

  it('recognises label fields and safely rejects absent or non-label field types', () => {
    expect(service.isLabel(null as unknown as CaseField)).toBe(false);
    expect(service.isLabel(new CaseField())).toBe(false);
    expect(service.isLabel(Object.assign(new CaseField(), { field_type: { type: 'Text' } }))).toBe(false);
    expect(service.isLabel(Object.assign(new CaseField(), { field_type: { type: 'Label' } }))).toBe(true);
  });
});
