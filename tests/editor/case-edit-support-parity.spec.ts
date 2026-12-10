import { describe, expect, it } from 'vitest';
import { CaseAccessUtils, CaseEditUtils, CaseField, CaseEventTrigger, WizardPage, WizardPageField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { removeTaskFromClientContext } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/case-edit-utils/case-edit.utils';
import { WizardFactoryService } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/wizard-factory.service';

export const registered = true;

const longAscii = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz1234567890!@£$%^&*()-=[];,./`<>?:"|{}_+';
const unicodeSource = 'Examples of non-ASCII characters: éこ¥🌍';
const unicodeEntities = 'Examples of non-ASCII characters: &#233;&#12371;&#165;&#55356;&#57101;';

function field(column?: number): CaseField {
  return Object.assign(new CaseField(), {
    wizardProps: Object.assign(new WizardPageField(), { page_column_no: column }),
  });
}

describe('Toolkit Case Edit support parity', () => {
  describe('CaseAccessUtils', () => {
    const access = new CaseAccessUtils();

    it('maps caseworker role categories', () => {
      expect(access.getMappedRoleCategories(['caseworker-something', 'role22'])).toEqual(['LEGAL_OPERATIONS']);
    });

    it('maps solicitor role categories', () => {
      expect(access.getMappedRoleCategories(['solicitor', 'role22'])).toEqual(['PROFESSIONAL']);
    });

    it('retains the legal operations default mapping', () => {
      expect(access.getMappedRoleCategories(['caseworker-something', 'role22'])).toEqual(['LEGAL_OPERATIONS']);
    });

    it('maps admin and caseworker categories together', () => {
      expect(access.getMappedRoleCategories(['caseworker-admin', 'role22'])).toEqual(['ADMIN', 'LEGAL_OPERATIONS']);
    });

    it('maps citizen role categories', () => {
      expect(access.getMappedRoleCategories(['citizen', 'role22'])).toEqual(['CITIZEN']);
    });

    it('maps CTSC role categories', () => {
      expect(access.getMappedRoleCategories(['ctsc', 'role22'])).toEqual(['CTSC']);
    });

    it('maps multiple role categories in source order', () => {
      expect(access.getMappedRoleCategories(['ctsc', 'citizen', 'judge'])).toEqual(['JUDICIAL', 'CITIZEN', 'CTSC']);
    });

    it('detects a role keyword that is present', () => {
      expect(access.roleHasKeyword('solicitor', ['solicitor'])).toBe(true);
    });

    it('returns false when a role keyword is absent', () => {
      expect(access.roleHasKeyword('dummy', [])).toBe(false);
    });

    it('creates the judicial access role name', () => {
      expect(access.getAMRoleName('dummy', 'JUDICIAL')).toBe('dummy-access-judiciary');
    });

    it('creates the citizen access role name', () => {
      expect(access.getAMRoleName('dummy', 'CITIZEN')).toBe('dummy-access-citizen');
    });

    it('creates the professional access role name', () => {
      expect(access.getAMRoleName('dummy', 'PROFESSIONAL')).toBe('dummy-access-professional');
    });

    it('creates the legal operations access role name', () => {
      expect(access.getAMRoleName('dummy', 'LEGAL_OPERATIONS')).toBe('dummy-access-legal-ops');
    });

    it('creates the admin access role name', () => {
      expect(access.getAMRoleName('dummy', 'ADMIN')).toBe('dummy-access-admin');
    });

    it('creates the CTSC access role name', () => {
      expect(access.getAMRoleName('dummy', 'CTSC')).toBe('dummy-access-ctsc');
    });

    it('preserves the requested begin time in the access payload', () => {
      const beginTime = new Date('2026-12-10T12:30:00.000Z');
      const payload = access.getAMPayload('assigner', 'actor', 'role', 'ADMIN', 'BASIC', 'case', { caseReference: 'ref', reason: 3435, otherReason: '' }, beginTime, null);
      expect(payload.requestedRoles[0].beginTime).toEqual(beginTime);
    });
  });

  describe('CaseEditUtils', () => {
    const edit = new CaseEditUtils();

    it('converts undefined input to an empty string', () => {
      expect(edit.convertNonASCIICharacters(undefined as unknown as string)).toBe('');
    });

    it('leaves an empty string unchanged', () => {
      expect(edit.convertNonASCIICharacters('')).toBe('');
    });

    it('escapes ampersands while preserving other ASCII and pound signs', () => {
      expect(edit.convertNonASCIICharacters(longAscii)).toBe(longAscii.replace(/&/g, '&#38;'));
    });

    it('preserves pound signs in ordinary text', () => {
      expect(edit.convertNonASCIICharacters('Cost: £2.50')).toBe('Cost: £2.50');
    });

    it('converts non-ASCII characters to decimal entities', () => {
      expect(edit.convertNonASCIICharacters(unicodeSource)).toBe(unicodeEntities);
      expect(edit.convertNonASCIICharacters('Examples of non-ASCII characters: 漢')).toBe('Examples of non-ASCII characters: &#28450;');
    });

    it('leaves text without numeric entity wrappers unchanged', () => {
      expect(edit.convertHTMLEntities('Hello World!')).toBe('Hello World!');
    });

    it('restores recognized decimal entities', () => {
      expect(edit.convertHTMLEntities(unicodeEntities)).toBe(unicodeSource);
    });

    it('removes only user task from client context', () => {
      const written: string[][] = [];
      const storage = { getItem: () => JSON.stringify({ client_context: { user_task: 'task', user_language: 'language' } }), setItem: (key: string, value: string) => written.push([key, value]) };
      removeTaskFromClientContext(storage as never);
      expect(written).toEqual([['clientContext', JSON.stringify({ client_context: { user_language: 'language' } })]]);
    });

    it('does nothing without session storage', () => {
      expect(() => removeTaskFromClientContext(null as never)).not.toThrow();
    });

    it('does nothing when client context has no user task', () => {
      const writes: string[] = [];
      const storage = { getItem: () => JSON.stringify({ client_context: { user_language: 'language' } }), setItem: (_key: string, value: string) => writes.push(value) };
      removeTaskFromClientContext(storage as never);
      expect(writes).toEqual([]);
    });
  });

  describe('WizardPage', () => {
    it('reports one-column pages as not multi-column', () => {
      const page = Object.assign(new WizardPage(), { case_fields: [field(1)] });
      expect(page.isMultiColumn()).toBe(false);
    });

    it('reports pages with a second column as multi-column', () => {
      const page = Object.assign(new WizardPage(), { case_fields: [field(2)] });
      expect(page.isMultiColumn()).toBe(true);
    });

    it('separates first and second column fields and defaults unset fields to column one', () => {
      const first = field(1);
      const defaultColumn = field(undefined);
      const second = field(2);
      const page = Object.assign(new WizardPage(), { case_fields: [first, defaultColumn, second] });
      expect(page.getCol1Fields()).toEqual([first, defaultColumn]);
      expect(page.getCol2Fields()).toEqual([second]);
    });
  });

  describe('WizardFactoryService', () => {
    it('creates a wizard with the event trigger pages', () => {
      const pages = [Object.assign(new WizardPage(), { id: 'page1' }), Object.assign(new WizardPage(), { id: 'page2' })];
      const trigger = Object.assign(new CaseEventTrigger(), { wizard_pages: pages });
      const wizard = new WizardFactoryService().create(trigger);
      expect(wizard.getPage('page1', () => true)).toBe(pages[0]);
      expect(wizard.getPage('page2', () => true)).toBe(pages[1]);
    });
  });
});
