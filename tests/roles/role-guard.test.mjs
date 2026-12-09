import '@angular/compiler';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { firstValueFrom } from 'rxjs';
import { DefaultUrlSerializer, UrlTree } from '@angular/router';
import { RoleGuard, RoleMatching } from '@hmcts/rpx-xui-core-lib/ui/role-guard';
import { RoleMatching as StateRoleMatching, RoleService } from '@hmcts/rpx-xui-core-lib/ui/role-state';

const route = data => /** @type {import('@angular/router').ActivatedRouteSnapshot} */ (/** @type {unknown} */ ({ data }));

test('role guard preserves the legacy creation, literal matching and denial contracts', async () => {
  const roles = new RoleService();
  const serializer = new DefaultUrlSerializer();
  const redirects = [];
  const router = /** @type {import('@angular/router').Router} */ (/** @type {unknown} */ ({ parseUrl: path => {
    redirects.push(path);
    return serializer.parse(path);
  } }));
  const guard = new RoleGuard(roles, router);

  assert.ok(guard);
  roles.roles = ['role_a', 'role_b'];
  assert.equal(await firstValueFrom(guard.canActivate(route({ roleMatching: RoleMatching.ANY, needsRole: ['role_a'] }))), true);
  assert.equal(await firstValueFrom(guard.canActivate(route({ roleMatching: RoleMatching.ALL, needsRole: ['role_a', 'role_b'] }))), true);
  const deniedAny = await firstValueFrom(guard.canActivate(route({
    roleMatching: RoleMatching.ANY, needsRole: ['role_c'], noRoleMatchRedirect: '/denied'
  })));
  assert.ok(deniedAny instanceof UrlTree);
  assert.equal(serializer.serialize(deniedAny), '/denied');
  const deniedAll = await firstValueFrom(guard.canActivate(route({
    roleMatching: RoleMatching.ALL, needsRole: ['role_c', 'role_b'], noRoleMatchRedirect: '/denied-many'
  })));
  assert.ok(deniedAll instanceof UrlTree);
  assert.equal(serializer.serialize(deniedAll), '/denied-many');
  assert.deepEqual(redirects, ['/denied', '/denied-many']);
});

test('role guard waits for role state before allowing a matching route', async () => {
  const roles = new RoleService();
  const router = /** @type {import('@angular/router').Router} */ (/** @type {unknown} */ ({ parseUrl: path => ({ path }) }));
  const guard = new RoleGuard(roles, router);
  let settled = false;
  const result = firstValueFrom(guard.canActivate(route({ needsRole: ['^staff$'] }))).then(value => {
    settled = true;
    return value;
  });

  await Promise.resolve();
  assert.equal(settled, false);
  roles.roles = ['staff'];
  assert.equal(await result, true);
});

test('role guard preserves ALL and default ANY matching and redirects denied routes', async () => {
  const roles = new RoleService();
  const redirects = [];
  const router = /** @type {import('@angular/router').Router} */ (/** @type {unknown} */ ({ parseUrl: path => { redirects.push(path); return { path }; } }));
  const guard = new RoleGuard(roles, router);
  roles.roles = ['staff-admin', 'caseworker'];

  assert.equal(await firstValueFrom(guard.canActivate(route({ needsRole: ['staff-admin', 'caseworker'], roleMatching: RoleMatching.ALL }))), true);
  assert.equal(await firstValueFrom(guard.canActivate(route({ needsRole: ['missing', 'caseworker'] }))), true);
  assert.deepEqual(await firstValueFrom(guard.canActivate(route({ needsRole: ['missing'], noRoleMatchRedirect: '/unauthorised' }))), { path: '/unauthorised' });
  assert.deepEqual(redirects, ['/unauthorised']);
});

test('role guard reuses the RoleMatching enum exported by role-state', () => {
  assert.strictEqual(RoleMatching, StateRoleMatching);
});
