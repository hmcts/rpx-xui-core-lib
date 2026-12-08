import '@angular/compiler';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GovUkFormGroupWrapperComponent as FromInvitation, GovUkFieldsetComponent as InvitationFieldset } from '@hmcts/rpx-xui-core-lib/ui/invitation';
import { GovUkFormGroupWrapperComponent, GovUkFieldsetComponent, RemoveHostDirective } from '@hmcts/rpx-xui-core-lib/ui/form-group';
import { GovUkFieldsetComponent as DateFieldset } from '@hmcts/rpx-xui-core-lib/ui/gov-date';
import { GovUkLabelComponent as FormLabel } from '@hmcts/rpx-xui-core-lib/ui/form-label';
import { GovUkLabelComponent as InputLabel } from '@hmcts/rpx-xui-core-lib/ui/gov-input';

test('invitation and standalone form-group entries share their wrapper and fieldset classes', () => {
  assert.equal(FromInvitation, GovUkFormGroupWrapperComponent);
  assert.equal(InvitationFieldset, GovUkFieldsetComponent);
});

test('date, form-group, form-label and input entries share their canonical fieldset and label classes', () => {
  assert.equal(DateFieldset, GovUkFieldsetComponent);
  assert.equal(InputLabel, FormLabel);
});

test('the standalone host-removal directive preserves the existing selector', () => {
  const definition = /** @type {{ selectors: string[][] }} */ (RemoveHostDirective.ɵdir);
  assert.equal(definition.selectors[0][1], 'appRemoveHost');
});

test('host-removal moves children out in order and removes an empty host', () => {
  const first = { name: 'first' }; const second = { name: 'second' };
  const parent = {
    children: [],
    insertBefore(child, before) { child.parentNode = this; this.children.splice(this.children.indexOf(before), 0, child); },
    removeChild(child) { this.children.splice(this.children.indexOf(child), 1); }
  };
  let remaining = [first, second];
  const host = { parentElement: parent, get firstChild() { return remaining[0] ?? null; } };
  parent.children = [host];
  const originalInsert = parent.insertBefore;
  parent.insertBefore = (child, before) => { remaining = remaining.slice(1); originalInsert.call(parent, child, before); };
  new RemoveHostDirective(/** @type {any} */ ({ nativeElement: host })).ngOnInit();
  assert.deepEqual(parent.children.map(child => child.name), ['first', 'second']);

  const root = { children: [parent] };
  const emptyHost = { parentElement: parent, firstChild: null };
  parent.children = [emptyHost];
  new RemoveHostDirective(/** @type {any} */ ({ nativeElement: emptyHost })).ngOnInit();
  assert.deepEqual(root.children, [parent]);
  assert.deepEqual(parent.children, []);
});
