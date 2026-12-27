import test from 'node:test';
import assert from 'node:assert/strict';
import { findForbiddenExternalImports } from './entry-graph-contract.mjs';

const nodeOnlyPackages = ['express', 'express-session', 'passport'];
const unrelatedPackages = ['ngx-editor', 'prosemirror-model', '@hmcts/media-viewer', '@hmcts/ccpay-web-component'];

test('rejects Node-only package names and their subpaths as bare externals', () => {
  assert.deepEqual(
    findForbiddenExternalImports(['@angular/core', 'express', 'express-session/store'], nodeOnlyPackages, unrelatedPackages),
    ['express', 'express-session/store'],
  );
});

test('rejects Node built-in module imports from browser entries', () => {
  assert.deepEqual(
    findForbiddenExternalImports(['@angular/core', 'node:fs/promises', 'fs'], nodeOnlyPackages, unrelatedPackages),
    ['node:fs/promises', 'fs'],
  );
});

test('rejects unrelated editor and application package imports', () => {
  assert.deepEqual(
    findForbiddenExternalImports(['@angular/core', '@hmcts/media-viewer/player'], nodeOnlyPackages, unrelatedPackages),
    ['@hmcts/media-viewer/player'],
  );
});

test('does not reject similarly prefixed but distinct packages', () => {
  assert.deepEqual(
    findForbiddenExternalImports(['expressive-utils', '@hmcts/ccpay-web-component-extra'], nodeOnlyPackages, unrelatedPackages),
    [],
  );
});

test('published browser helpers declare their tslib runtime dependency', async () => {
  const { readFile } = await import('node:fs/promises');
  const { default: semver } = await import('semver');
  const manifest = JSON.parse(await readFile(new URL('../../projects/core-lib/package.json', import.meta.url), 'utf8'));
  assert.ok(manifest.dependencies.tslib, 'Core must declare tslib for strict package linkers');
  assert.ok(semver.satisfies('2.9.1', manifest.dependencies.tslib));
});

test('CurrentUserService has a small public entrypoint and notifier reexports the same package entry', async () => {
  const { readFile } = await import('node:fs/promises');
  const currentUser = await readFile(new URL('../../projects/core-lib/case/current-user/public-api.ts', import.meta.url), 'utf8');
  const notifier = await readFile(new URL('../../projects/core-lib/case/notifier/public-api.ts', import.meta.url), 'utf8');

  assert.match(currentUser, /CurrentUserService/);
  assert.match(currentUser, /CURRENT_USER_DETAILS/);
  assert.match(currentUser, /USER_INFO_SESSION_KEY/);
  assert.match(notifier, /export \{ CURRENT_USER_DETAILS, CurrentUserService, USER_INFO_SESSION_KEY \} from '@hmcts\/rpx-xui-core-lib\/case\/current-user'/);
  assert.match(notifier, /export type \{ RoleAssignmentInfo, UserDetails, UserInfo \} from '@hmcts\/rpx-xui-core-lib\/case\/current-user'/);
  assert.doesNotMatch(notifier, /from '\.\/lib\/shared\/(?:domain\/user\/(?:user-info|user-details|role-assignment-info)\.model|services\/session\/current-user\.service)'/);
});
