import { describe, expect, it } from 'vitest';
import { createRichTextHost } from './rich-text-host';

export const registered = true;

describe('Toolkit rich-text visible markup safety parity', () => {
  it('rejects a plain script tag entered as visible editor text', async () => {
    const fixture = await createRichTextHost();
    try {
      const control = fixture.componentInstance.formGroup.get('notes');
      control.setValue('<p>&lt;script&gt;alert("xss")&lt;/script&gt;</p>');
      fixture.detectChanges();
      await fixture.whenStable();
      expect(control.hasError('unsafeRichText')).toBe(true);
    } finally {
      fixture.destroy();
    }
  });

  it('rejects obfuscated dangerous tag-like text in the mounted component form control', async () => {
    const fixture = await createRichTextHost();
    try {
      const control = fixture.componentInstance.formGroup.get('notes');
      const unsafeValues = [
        '<p>&lt; script&gt;alert("xss")&lt; / script&gt;</p>',
        '<p>&lt;s c r i p t&gt;alert("xss")&lt;/s c r i p t&gt;</p>',
        '<p>&lt;\tiframe&gt;unsafe&lt;\n/ iframe&gt;</p>',
        '<p>&lt;s\u2003v\u2003g&gt;unsafe&lt;/s\u2003v\u2003g&gt;</p>',
        '<p>&lt; a href="https://example.com"&gt;unsafe link&lt; / a&gt;</p>',
        '<p>&lt; defendent onclick="alert(1)"&gt;unsafe&lt; / defendent&gt;</p>'
      ];

      for (const value of unsafeValues) {
        control.setValue(value);
        fixture.detectChanges();
        await fixture.whenStable();
        expect(control.hasError('unsafeRichText'), value).toBe(true);
      }
    } finally {
      fixture.destroy();
    }
  });

  it('allows a plain non-dangerous tag-like value', async () => {
    const fixture = await createRichTextHost();
    try {
      const control = fixture.componentInstance.formGroup.get('notes');
      control.setValue('<p>&lt;defendent&gt;Test&lt;/defendent&gt;</p>');
      fixture.detectChanges();
      await fixture.whenStable();
      expect(control.hasError('unsafeRichText')).toBe(false);
    } finally {
      fixture.destroy();
    }
  });

  it('allows ordinary tag-like text containing whitespace', async () => {
    const fixture = await createRichTextHost();
    try {
      const control = fixture.componentInstance.formGroup.get('notes');
      control.setValue('<p>&lt; defendent&gt;Test&lt; / defendent&gt;</p>');
      fixture.detectChanges();
      await fixture.whenStable();
      expect(control.hasError('unsafeRichText')).toBe(false);
    } finally {
      fixture.destroy();
    }
  });

  it('rejects event-handler attributes entered as visible text', async () => {
    const fixture = await createRichTextHost();
    try {
      const control = fixture.componentInstance.formGroup.get('notes');
      control.setValue('<p>&lt;defendent onclick="alert(1)"&gt;Test&lt;/defendent&gt;</p>');
      fixture.detectChanges();
      await fixture.whenStable();
      expect(control.hasError('unsafeRichText')).toBe(true);
    } finally {
      fixture.destroy();
    }
  });

  it('allows supported strong markup in the submitted control value', async () => {
    const fixture = await createRichTextHost();
    try {
      const control = fixture.componentInstance.formGroup.get('notes');
      control.setValue('<p><strong>Safe formatted text</strong></p>');
      fixture.detectChanges();
      await fixture.whenStable();
      expect(control.hasError('unsafeRichText')).toBe(false);
    } finally {
      fixture.destroy();
    }
  });
});
