import { CaseField, WizardPage } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { describe, expect, it } from 'vitest';
import { Wizard } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/domain/wizard.model';

export const registered = true;

function page(id: string, order: number, fields?: CaseField[]): WizardPage {
  const model = Object.assign(new WizardPage(), { id, order });
  if (fields !== undefined) model.case_fields = fields;
  return model;
}

function wizardWithThreePages(): { wizard: Wizard; first: WizardPage; middle: WizardPage; last: WizardPage } {
  const first = page('first', 1);
  const middle = page('middle', 2);
  const last = page('last', 3);
  return { wizard: new Wizard([first, middle, last]), first, middle, last };
}

describe('Wizard model original assertion parity', () => {
  it('distinguishes a present page from a missing page', () => {
    const { wizard } = wizardWithThreePages();

    expect(wizard.hasPage('middle')).toBe(true);
    expect(wizard.hasPage('missing')).toBe(false);
  });

  it('throws the stable page-not-found error for lookup and navigation', () => {
    const { wizard } = wizardWithThreePages();

    for (const lookup of [
      () => wizard.getPage('missing', () => true),
      () => wizard.nextPage('missing', () => true),
      () => wizard.previousPage('missing', () => true)
    ]) {
      expect(lookup).toThrowError(new Error('No page for ID: missing'));
    }
  });

  it('returns no adjacent page at the visible boundaries and reports prior-page state', () => {
    const { wizard } = wizardWithThreePages();
    const visible = () => true;

    expect(wizard.previousPage('first', visible)).toBeUndefined();
    expect(wizard.nextPage('last', visible)).toBeUndefined();
    expect(wizard.hasPreviousPage('first', visible)).toBe(false);
    expect(wizard.hasPreviousPage('middle', visible)).toBe(true);
  });

  it('skips a hidden middle page in both navigation directions', () => {
    const { wizard, first, middle, last } = wizardWithThreePages();
    const canShow = (candidate: WizardPage) => candidate !== middle;

    expect(wizard.nextPage(first.id, canShow)).toBe(last);
    expect(wizard.previousPage(last.id, canShow)).toBe(first);
  });

  it('returns undefined when every wizard page is hidden', () => {
    const { wizard, first, last } = wizardWithThreePages();
    const hidden = () => false;

    expect(wizard.firstPage(hidden)).toBeUndefined();
    expect(wizard.nextPage(first.id, hidden)).toBeUndefined();
    expect(wizard.previousPage(last.id, hidden)).toBeUndefined();
  });

  it('finds a field after a page with no case fields and returns undefined for an absent field', () => {
    const matchingField = Object.assign(new CaseField(), { id: 'caseField1' });
    const pageWithoutFields = page('without-fields', 1);
    const matchingPage = page('matching', 2, [matchingField]);
    const wizard = new Wizard([pageWithoutFields, matchingPage]);

    expect(pageWithoutFields.case_fields).toBeUndefined();
    expect(wizard.findWizardPage('caseField1')).toBe(matchingPage);
    expect(wizard.findWizardPage('missingField')).toBeUndefined();
  });

  it('returns pages in reverse order without mutating navigation order', () => {
    const { wizard, first, middle, last } = wizardWithThreePages();
    const originalPages = [...wizard.pages];

    expect(wizard.reverse()).toEqual([last, middle, first]);
    expect(wizard.pages).toEqual(originalPages);
    expect(wizard.firstPage(() => true)).toBe(first);
  });
});
