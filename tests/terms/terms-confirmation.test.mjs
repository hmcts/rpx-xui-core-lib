import '@angular/compiler';
import assert from 'node:assert/strict';
import { SecurityContext } from '@angular/core';
import { test } from 'node:test';
import { TermsAndConditionsComponent } from '@hmcts/rpx-xui-core-lib/terms/display';
import { TcConfirmComponent } from '@hmcts/rpx-xui-core-lib/terms/confirmation';

test('terms display delegates HTML sanitization with the HTML security context', () => {
  const calls = [];
  const sanitizer = {
    sanitize(context, content) {
      calls.push([context, content]);
      return '<p>Safe</p>';
    }
  };
  const component = new TermsAndConditionsComponent(/** @type {never} */ (sanitizer));
  const input = '<script>alert(1)</script><p>Safe</p>';

  assert.equal(component.sanitizeHtml(input), '<p>Safe</p>');
  assert.deepEqual(calls, [[SecurityContext.HTML, input]]);
});

test('confirmation button emits the confirm event', () => {
  const component = new TcConfirmComponent();
  let eventCount = 0;
  component.confirm.subscribe(() => eventCount++);

  component.onClick();

  assert.equal(eventCount, 1);
});
