import { CaseField, FieldsUtils, ShowCondition, WizardPage } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { describe, expect, it } from 'vitest';
// Intended location: tests/editor. This internal-service contract proves source
// parity; it does not add a public export or claim installed consumer adoption.
import { ValidPageListCaseFieldsService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/valid-page-list-caseFields.service';

function field(id: string, value: unknown, type = 'Text'): CaseField {
  return Object.assign(new CaseField(), {
    id, label: id, display_context: 'OPTIONAL', field_type: { id: type, type }, value
  });
}

function page(id: string, fields: CaseField[], condition?: string): WizardPage {
  return Object.assign(new WizardPage(), {
    id, label: id, case_fields: fields, show_condition: condition,
    parsedShowCondition: ShowCondition.getInstance(condition)
  });
}

function setup() {
  const mode = field('mode', 'hidden');
  const keptText = field('keptText', 'Saved text');
  const keptNumber = field('keptNumber', 99, 'Number');
  const keptBoolean = field('keptBoolean', true, 'YesOrNo');
  const hidden = field('hidden', 'Saved hidden text');
  const unvisited = field('unvisited', 'Saved unvisited text');
  const always = page('always', [keptText, keptNumber]);
  const shown = page('shown', [keptBoolean], 'mode="show"');
  const hiddenPage = page('hidden', [hidden], 'mode="hidden"');
  return {
    service: new ValidPageListCaseFieldsService(new FieldsUtils()),
    pages: [always, shown, hiddenPage], hiddenPage,
    eventFields: [mode, keptText, keptNumber, keptBoolean, hidden, unvisited],
    formFields: { mode: 'show' }
  };
}

function submission() {
  return {
    keptText: 'Edited text retained', keptNumber: 0, keptBoolean: false,
    hidden: 'Hidden page value', unvisited: 'Unvisited page value'
  };
}

describe('Valid-page submission field retention parity', () => {
  it('returns exact visible-page field IDs using current form conditions instead of saved values', () => {
    const { service, pages, eventFields, formFields } = setup();
    const visible = service.validPageListCaseFields(pages, eventFields, formFields);
    expect(visible.map(item => item.id)).toEqual(['keptText', 'keptNumber', 'keptBoolean']);
    // A second evaluation changes the real condition input, not a mocked matcher.
    const changed = service.validPageListCaseFields(pages, eventFields, { mode: 'hidden' });
    expect(changed.map(item => item.id)).toEqual(['keptText', 'keptNumber', 'hidden']);
    expect(eventFields.find(item => item.id === 'mode')?.value).toBe('hidden');
    expect(formFields).toEqual({ mode: 'show' });
  });

  it('prunes hidden and unvisited fields in place while retaining exact submitted text zero and false values', () => {
    const { service, pages, eventFields, formFields } = setup();
    const event = { data: submission() };
    service.deleteNonValidatedFields(pages, event.data, eventFields, false, formFields);
    expect(event.data).toStrictEqual({
      keptText: 'Edited text retained', keptNumber: 0, keptBoolean: false
    });
  });

  it('preserves every submitted field when navigating from the previous page', () => {
    const { service, pages, eventFields, formFields } = setup();
    const event = { data: submission() };
    service.deleteNonValidatedFields(pages, event.data, eventFields, true, formFields);
    expect(event.data).toStrictEqual({
      keptText: 'Edited text retained', keptNumber: 0, keptBoolean: false,
      hidden: 'Hidden page value', unvisited: 'Unvisited page value'
    });
  });

  it('retains submitted data when the valid page list or its visible field set is empty', () => {
    const { service, hiddenPage, eventFields, formFields } = setup();
    const emptyCases: WizardPage[][] = [[], [hiddenPage]];
    for (const pages of emptyCases) {
      expect(service.validPageListCaseFields(pages, eventFields, formFields)).toEqual([]);
      const event = { data: submission() };
      service.deleteNonValidatedFields(pages, event.data, eventFields, false, formFields);
      expect(event.data).toStrictEqual({
        keptText: 'Edited text retained', keptNumber: 0, keptBoolean: false,
        hidden: 'Hidden page value', unvisited: 'Unvisited page value'
      });
    }
  });
});
