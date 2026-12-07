import '@angular/compiler';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LetContext, LetDirective } from '@hmcts/rpx-xui-core-lib/ui/let';

test('let directive exposes and updates both template context aliases', () => {
  /** @type {any} */ let context = null;
  const viewContainer = /** @type {any} */ ({ createEmbeddedView(_template, value) { context = value; return {}; } });
  const directive = new LetDirective(viewContainer, /** @type {any} */ ({}));
  assert.ok(context instanceof LetContext);
  directive.xuilibLet = 'first';
  assert.equal(context.$implicit, 'first');
  assert.equal(context.xuilibLet, 'first');
  directive.xuilibLet = 'second';
  assert.equal(context.$implicit, 'second');
  assert.equal(context.xuilibLet, 'second');
  assert.equal(LetDirective.ngTemplateContextGuard(directive, context), true);
  assert.equal(LetDirective.ngTemplateContextGuard(/** @type {any} */ ({}), context), false);
});
