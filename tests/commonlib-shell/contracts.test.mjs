import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const root = resolve(import.meta.dirname, '../..');

async function read(relativePath) {
  return readFile(resolve(root, relativePath), 'utf8');
}

test('main wrapper has an independent public entry and preserves its CommonLib inputs and output', async () => {
  const [entry, implementation, template, module, packageConfig] = await Promise.all([
    read('projects/core-lib/ui/hmcts-main-wrapper/public-api.ts'),
    read('projects/core-lib/ui/hmcts-main-wrapper/hmcts-main-wrapper.component.ts'),
    read('projects/core-lib/ui/hmcts-main-wrapper/hmcts-main-wrapper.component.html'),
    read('projects/core-lib/ui/hmcts-main-wrapper/hmcts-main-wrapper.module.ts'),
    read('projects/core-lib/ng-package.json'),
  ]);

  for (const symbol of ['HmctsMainWrapperComponent', 'HmctsMainWrapperModule', 'HmctsBannerInfo']) {
    assert.match(entry, new RegExp(`\\b${symbol}\\b`), `The wrapper public entry must export ${symbol}`);
  }
  for (const input of ['backLink', 'title', 'summaryErrors', 'banner', 'actionButtons', 'showWarningMessage']) {
    assert.match(implementation, new RegExp(`@Input\\(\\)\\s*(?:public\\s+)?(?:set\\s+)?${input}\\b`), `Missing public input ${input}`);
  }
  assert.match(implementation, /selector:\s*'xuilib-hmcts-main-wrapper'/);
  assert.match(implementation, /@Output\(\)\s*(?:public\s+)?backEvent = new EventEmitter<void>\(\)/);
  assert.match(implementation, /action\(\): void/);
  assert.match(implementation, /isFromValid/);
  assert.match(template, /<ng-content><\/ng-content>/);
  assert.match(module, /HmctsErrorSummaryModule/);
  assert.match(module, /BannerModule/);
  assert.match(packageConfig, /ui\/hmcts-main-wrapper/);
});
test('primary navigation has a separate public entry and preserves the CommonLib contract', async () => {
  const [entry, implementation, template, module, packageConfig] = await Promise.all([
    read('projects/core-lib/ui/hmcts-primary-navigation/public-api.ts'),
    read('projects/core-lib/ui/hmcts-primary-navigation/hmcts-primary-navigation.component.ts'),
    read('projects/core-lib/ui/hmcts-primary-navigation/hmcts-primary-navigation.component.html'),
    read('projects/core-lib/ui/hmcts-primary-navigation/hmcts-primary-navigation.module.ts'),
    read('projects/core-lib/ng-package.json'),
  ]);

  for (const symbol of ['HmctsPrimaryNavigationComponent', 'HmctsPrimaryNavigationModule']) {
    assert.match(entry, new RegExp(`\\b${symbol}\\b`), `The navigation public entry must export ${symbol}`);
  }
  assert.match(implementation, /selector:\s*'xuilib-hmcts-primary-navigation'/);
  for (const input of ['userLoggedIn', 'label', 'items', 'isBrandedHeader']) {
    assert.match(implementation, new RegExp(`@Input\\(\\)(?: public)? (?:set )?${input}\\b`), `Missing public input ${input}`);
  }
  assert.match(template, /\[routerLink\]="item\.href"/);
  assert.match(template, /\{\{\s*item\.text\s*\|\s*rpxTranslate\s*\}\}/);
  assert.match(module, /RouterModule/);
  assert.match(module, /RpxTranslationModule/);
  assert.match(packageConfig, /ui\/hmcts-primary-navigation/);
});

test('CommonLib component arrays remain exported in source order with Core component identities', async () => {
  const [entry, implementation] = await Promise.all([
    read('projects/core-lib/commonlib/public-api.ts'),
    read('projects/core-lib/commonlib/exui-common-lib.module.ts'),
  ]);
  assert.match(entry, /export\s*\{[^}]*\bCOMMON_COMPONENTS\b[^}]*\bGOV_UI_COMPONENTS\b[^}]*\}\s+from\s+['"]\.\/exui-common-lib\.module['"]/s);
  const importedSymbols = new Map();
  for (const match of implementation.matchAll(/import\s*\{([^}]+)\}\s*from\s*['"]@hmcts\/rpx-xui-core-lib\/([^'"]+)['"]/gs)) {
    for (const symbol of match[1].split(',')) importedSymbols.set(symbol.trim(), match[2]);
  }

  const expected = {
    COMMON_COMPONENTS: [
      'ExuiPageWrapperComponent', 'TermsAndConditionsComponent', 'TcDisplayHtmlComponent', 'TcDisplayPlainComponent',
      'TcConfirmComponent', 'ContactDetailsComponent', 'FeatureToggleDirective', 'LetDirective', 'SafeHtmlDirective',
      'HmctsSessionDialogComponent', 'UserListComponent', 'UserDetailsComponent', 'InviteUserPermissionComponent',
      'InviteUserFormComponent', 'ShareCaseComponent', 'ShareCaseConfirmComponent', 'SelectedCaseListComponent',
      'SelectedCaseComponent', 'SelectedCaseConfirmComponent', 'UserSelectComponent', 'TabComponent',
      'AccessibilityComponent', 'DueDateComponent', 'CheckboxListComponent', 'ServiceMessageComponent',
      'ServiceMessagesComponent', 'LoadingSpinnerComponent', 'GenericFilterComponent', 'CookieBannerComponent',
      'FindPersonComponent', 'SearchJudicialsComponent', 'FindLocationComponent', 'FindTaskNameComponent',
      'SearchLocationComponent', 'FindServiceComponent', 'SearchServiceComponent', 'FindWorkTypeComponent',
      'SearchWorkTypeComponent', 'SearchVenueComponent', 'PaginationComponent', 'WriteAddressFieldComponent',
      'WriteAddressInputsComponent',
    ],
    GOV_UI_COMPONENTS: [
      'HmctsIdentityBarComponent', 'HmctsPaginationComponent', 'HmctsSubNavigationComponent',
      'HmctsPrimaryNavigationComponent', 'HmctsErrorSummaryComponent', 'HmctsMainWrapperComponent',
      'HmctsBannerComponent', 'GovukTableComponent', 'GovUkInputComponent', 'GovUkCheckboxComponent',
      'GovUkFormGroupWrapperComponent', 'GovUkLabelComponent', 'GovUkErrorMessageComponent',
      'GovUkFieldsetComponent', 'GovUkDateComponent', 'GovUkCheckboxesComponent', 'GovUkRadioComponent',
      'GovUkRadiosComponent', 'GovUkSelectComponent', 'GovUkTextareaComponent', 'GovUkFileUploadComponent',
      'RemoveHostDirective',
    ],
  };

  // The published unions omit structural subtypes. Pin the remaining constructors in source order
  // because TypeScript inference can otherwise reorder them between independent builds.
  const structuralSubtypes = {
    COMMON_COMPONENTS: [
      'ExuiPageWrapperComponent', 'TcDisplayPlainComponent', 'TcConfirmComponent', 'ContactDetailsComponent',
      'HmctsSessionDialogComponent', 'UserListComponent', 'UserDetailsComponent', 'InviteUserPermissionComponent',
      'InviteUserFormComponent', 'UserSelectComponent', 'TabComponent', 'AccessibilityComponent',
      'FindLocationComponent', 'FindServiceComponent', 'FindWorkTypeComponent', 'PaginationComponent',
      'WriteAddressInputsComponent',
    ],
    GOV_UI_COMPONENTS: [
      'GovUkInputComponent', 'GovUkFieldsetComponent', 'GovUkDateComponent',
      'GovUkSelectComponent', 'GovUkTextareaComponent', 'GovUkFileUploadComponent',
    ],
  };

  for (const [name, values] of Object.entries(expected)) {
    const match = implementation.match(new RegExp(`export const ${name}: \\(([^)]+)\\)\\[\\] = \\[([\\s\\S]*?)\\n\\];`));
    assert.ok(match, `${name} must be exported from the Core CommonLib compatibility module`);
    const constructors = match[1].split('|').map(member => member.trim());
    const inSourceOrder = values.filter(value => !structuralSubtypes[name].includes(value)).map(value => `typeof ${value}`);
    assert.deepEqual(constructors, inSourceOrder, `${name} must declare its constructor union in source order`);
    const actual = [...match[2].matchAll(/^\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*,?\s*$/gm)].map((item) => item[1]);
    assert.deepEqual(actual, values, `${name} must preserve source order and component class identity`);
    for (const component of values) {
      const entryPath = importedSymbols.get(component);
      assert.ok(entryPath, `${component} must use a Core public class identity`);
      const componentEntry = await read(`projects/core-lib/${entryPath}/public-api.ts`);
      assert.match(componentEntry, new RegExp(`\\b${component}\\b`), `${component} must be exported by ${entryPath}`);
    }
  }
});
