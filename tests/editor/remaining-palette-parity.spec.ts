import { CaseField, CaseEventTrigger, WizardPage } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { DashPipe, FixedRadioListPipe } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { IsMandatoryPipe } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { describe, expect, it } from 'vitest';
import { CaseFieldService } from '../../projects/core-lib/case/editor-source/lib/shared/services/case-fields/case-field.service';
import { WizardFactoryService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/wizard-factory.service';

export const registered = true;

describe('Palette utility migration contracts', () => {
  it.each([
    ['null field', null, false], ['absent context', {}, false], ['empty context', { display_context: '' }, false],
    ['unknown context', { display_context: 'OTHER' }, false],
    ['optional context', { display_context: 'OPTIONAL' }, false], ['readonly context', { display_context: 'READONLY' }, false],
    ['mandatory context', { display_context: 'MANDATORY' }, true], ['lowercase context', { display_context: 'mandatory' }, true]
  ] as const)('identifies mandatory state for %s through the real field service', (_description, field, expected) => {
    expect(new IsMandatoryPipe(new CaseFieldService()).transform(field as CaseField)).toBe(expected);
  });

  it.each([['empty string', '', '-'], ['null', null, '-'], ['undefined', undefined, '-'], ['text', 'Case name', 'Case name'], ['whitespace', ' ', ' ']])(
    'formats the dash fallback for %s', (_description, value, expected) => {
      expect(new DashPipe().transform(value)).toBe(expected);
    }
  );

  it.each([
    ['first code', 'F', 'Female'], ['second code', 'M', 'Male'], ['third code', 'O', 'Other'],
    ['unknown code', 'X', ''], ['undefined code', undefined, ''], ['null code', null, '']
  ])('maps the fixed radio label for %s', (_description, value, expected) => {
    const items = [{ code: 'F', label: 'Female' }, { code: 'M', label: 'Male' }, { code: 'O', label: 'Other' }];
    expect(new FixedRadioListPipe().transform(value, items)).toBe(expected);
    expect(items.map(item => item.code)).toEqual(['F', 'M', 'O']);
  });
});

describe('Wizard factory migration contracts', () => {
  it('creates a working ordered wizard without replacing page identities or mutating route pages', () => {
    const second = Object.assign(new WizardPage(), { id: 'second', order: 2 });
    const first = Object.assign(new WizardPage(), { id: 'first', order: 0 });
    const pages = [second, first];
    const wizard = new WizardFactoryService().create({ wizard_pages: pages } as CaseEventTrigger);
    expect(wizard.getPage('first', () => true)).toBe(first);
    expect(wizard.getPage('second', () => true)).toBe(second);
    expect(wizard.firstPage(() => true)).toBe(first);
    expect(wizard.nextPage('first', () => true)).toBe(second);
    expect(wizard.previousPage('second', () => true)).toBe(first);
    expect(pages).toEqual([second, first]);
    expect(wizard.pages).not.toBe(pages);
  });

  it('retains conditional page filtering on the created wizard', () => {
    const hidden = Object.assign(new WizardPage(), { id: 'hidden', order: 0 });
    const shown = Object.assign(new WizardPage(), { id: 'shown', order: 1 });
    const wizard = new WizardFactoryService().create({ wizard_pages: [hidden, shown] } as CaseEventTrigger);
    const visible = (page: WizardPage) => page !== hidden;
    expect(wizard.firstPage(visible)).toBe(shown);
    expect(wizard.getPage('hidden', visible)).toBeUndefined();
    expect(wizard.previousPage('shown', visible)).toBeUndefined();
  });
});
