import { TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import {
  containsUnsafeRichTextMarkup, removeUnsafeRichTextElements, sanitiseRichTextDocument, sanitiseRichTextValue
} from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { afterEach, describe, expect, it } from 'vitest';
import { createRichTextHost } from './rich-text-host';

export const registered = true;

const separatorFamilies: [string, number[]][] = [
  ['ASCII control and space', [0x00, 0x09, 0x0a, 0x1f, 0x20]],
  ['DEL C1 and non-breaking space', [0x7f, 0x80, 0x9f, 0xa0]],
  ['Ogham space', [0x1680]],
  ['Unicode space range', [0x2000, 0x2005, 0x200a]],
  ['line and paragraph separators', [0x2028, 0x2029]],
  ['narrow and medium mathematical spaces', [0x202f, 0x205f]],
  ['ideographic space and byte-order mark', [0x3000, 0xfeff]]
];

afterEach(() => TestBed.resetTestingModule());

function encodedText(value: string): string {
  const container = document.createElement('div');
  container.textContent = value;
  return container.innerHTML;
}

describe('Rich text visible-markup validation', () => {
  it.each(separatorFamilies)('recognizes rejected tag text across %s without rejecting ordinary Welsh prose', (_name, codes) => {
    for (const code of codes) {
      const separator = String.fromCodePoint(code);
      const rejected = [
        `<${separator}ScRiPt>`, `<scr${separator}ipt>`, `<${separator}/${separator}script>`,
        `<${separator}a href="https://example.invalid">`, `<if${separator}rame/>`
      ];
      for (const value of rejected) {
        expect(containsUnsafeRichTextMarkup(`Cofnod diogel ${value} diwedd`), `U+${code.toString(16)} ${JSON.stringify(value)}`).toBe(true);
      }
      expect(containsUnsafeRichTextMarkup(`Cofnod${separator}Cymraeg a thystiolaeth.`), `safe prose U+${code.toString(16)}`).toBe(false);
    }
  });

  it('accepts supported formatting and literal Welsh comparisons without treating every angle bracket as unsafe', () => {
    for (const value of ['Mae 2 < 5 a 8 > 3.', 'Tystiolaeth: ŵ, ŷ, â, ê, î, ô, û.', '<b>Cofnod</b> <i>diogel</i> <u>heddiw</u>', 'script yw enw’r maes, nid tag.', '<strong>Datganiad</strong><br>Y llys']) {
      expect(containsUnsafeRichTextMarkup(value), value).toBe(false);
    }
  });

  it('removes unsafe element subtrees while retaining safe siblings and their supported formatting', () => {
    const documentElement = new DOMParser().parseFromString(
      '<p><b>Cofnod diogel</b></p><script>discard script text</script><iframe>discard frame text</iframe><p><i>Tystiolaeth Gymraeg</i><br><u>Diwedd</u></p>', 'text/html'
    );
    const first = documentElement.body.firstElementChild;
    const last = documentElement.body.lastElementChild;
    removeUnsafeRichTextElements(documentElement);
    expect(documentElement.body.innerHTML).toBe('<p><b>Cofnod diogel</b></p><p><i>Tystiolaeth Gymraeg</i><br><u>Diwedd</u></p>');
    expect(documentElement.body.firstElementChild).toBe(first);
    expect(documentElement.body.lastElementChild).toBe(last);
    expect(documentElement.querySelector('script,iframe')).toBeNull();
  });

  it('strips unsupported attributes and elements without losing valid formatted sibling content', () => {
    const input = '<p onclick="ignored()"><b>Cofnod diogel</b></p><img src="unrequested"><p><i>Tystiolaeth</i><br><u>Diwedd</u></p>';
    const expected = '<p><b>Cofnod diogel</b></p><p><i>Tystiolaeth</i><br><u>Diwedd</u></p>';
    expect(sanitiseRichTextValue(input)).toBe(expected);
    const documentElement = new DOMParser().parseFromString(input, 'text/html');
    expect(sanitiseRichTextDocument(documentElement)).toBe(expected);
  });

  it('uses the body of a document whose metadata starts after a byte-order mark', () => {
    const input = '\uFEFF<meta charset="utf-8"><title>Draft document title</title><p>Body text</p>';
    expect(sanitiseRichTextValue(input)).toBe('<p>Body text</p>');
  });

  it('preserves leading whitespace and formatting in a fragment without a title', () => {
    const input = ' \t<meta charset="utf-8"><p><strong>Fragment</strong></p>';
    expect(sanitiseRichTextValue(input)).toBe(' \t<p><strong>Fragment</strong></p>');
    // A legacy CaseField.value can come from JSON as a number.
    expect(sanitiseRichTextValue(123 as unknown as string)).toBe('123');
  });

  it('propagates encoded obfuscated text invalidity to the real parent form and recovers without dropping safe sibling values', async () => {
    // This is the real editor's programmatic parent-control path, not a clipboard/browser typing claim.
    const visible = 'Cofnod diogel <scr\u2009ipt> testun';
    const fixture = await createRichTextHost(false, `<p>${encodedText(visible)}</p>`);
    await fixture.whenStable();
    const parent = fixture.componentInstance.formGroup;
    parent.addControl('safeSibling', new FormControl('Tystiolaeth Gymraeg ŵ a ŷ'));
    const notes = parent.get('notes');
    expect(notes.errors).toEqual({ unsafeRichText: {} });
    expect(parent.invalid).toBe(true);
    expect((fixture.nativeElement as HTMLElement).querySelector('[contenteditable=true]')?.textContent).toContain('Cofnod diogel');
    expect(parent.getRawValue().safeSibling).toBe('Tystiolaeth Gymraeg ŵ a ŷ');

    const valid = '<p><b>Cofnod diogel</b>: Mae 2 &lt; 5; ŵ a ŷ.</p>';
    notes.setValue(valid);
    await fixture.whenStable();
    expect(notes.errors).toBeNull();
    expect(parent.valid).toBe(true);
    const submitted = new DOMParser().parseFromString(parent.getRawValue().notes, 'text/html');
    expect(submitted.body.textContent).toBe('Cofnod diogel: Mae 2 < 5; ŵ a ŷ.');
    expect(submitted.querySelector('b')?.textContent).toBe('Cofnod diogel');
    expect(parent.getRawValue().safeSibling).toBe('Tystiolaeth Gymraeg ŵ a ŷ');
    fixture.destroy();
  });
});
