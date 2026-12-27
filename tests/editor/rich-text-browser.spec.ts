import { describe, expect, it } from 'vitest';
import { TextSelection } from 'prosemirror-state';
import { createRichTextHost } from './rich-text-host';

export const registered = true;

type RichTextFixture = Awaited<ReturnType<typeof createRichTextHost>>;

function selectText(fixture: RichTextFixture, text: string): void {
  const view = fixture.componentInstance.editor.view;
  let start: number | undefined;
  view.state.doc.descendants((node, position) => {
    if (node.isText && node.text?.includes(text)) {
      start = position + node.text.indexOf(text);
      return false;
    }
    return true;
  });
  expect(start).toBeDefined();
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, start!, start! + text.length)));
}

function clickToolbar(fixture: RichTextFixture, label: string): void {
  const button = fixture.nativeElement.querySelector(`[aria-label="${label}"]`) as HTMLButtonElement;
  button.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
  button.click();
}

async function updateSelect(select: HTMLSelectElement, value: string): Promise<void> {
  select.value = value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('Rich text migration contract', () => {
  it('renders the real editable control and formatting toolbar', async () => {
    const fixture = await createRichTextHost();
    expect(fixture.nativeElement.querySelector('[contenteditable=true]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[aria-label="Numbered List"]')).not.toBeNull();
    fixture.destroy();
  });

  it('preserves adjacent legal placeholders through the mounted case editor', async () => {
    const value = '<p>the child[ren] [was] / [were] present and the child[ren] [is] / [are] protected</p>';
    const fixture = await createRichTextHost(true);

    try {
      const component = fixture.componentInstance;
      const control = component.formGroup.get('notes');
      control.setValue(value);
      await fixture.whenStable();

      const editor = fixture.nativeElement.querySelector('.ProseMirror') as HTMLElement;
      expect(control.value).toBe(value);
      expect(editor.textContent).toBe('the child[ren] [was] / [were] present and the child[ren] [is] / [are] protected');
      expect(control.hasError('markDownPattern')).toBe(false);
    } finally {
      fixture.destroy();
    }
  });

  it('normalises adjacent lowercase Markdown references through the mounted case editor', async () => {
    const fixture = await createRichTextHost(true);
    try {
      const control = fixture.componentInstance.formGroup.get('notes');
      const editor = fixture.nativeElement.querySelector('.ProseMirror') as HTMLElement;
      control.setValue('<p>[test][hello]</p>');
      await fixture.whenStable();

      expect(control.value).toBe('<p>test</p>');
      expect(editor.textContent).toBe('test');

      for (const value of ['[DATE][TIME]', '[1][a]']) {
        control.setValue(`<p>${value}</p>`);
        await fixture.whenStable();
        expect(control.value).toBe(`<p>${value}</p>`);
        expect(editor.textContent).toBe(value);
      }
    } finally {
      fixture.destroy();
    }
  });

  it('keeps one toolbar tab stop and wraps arrow-key navigation between controls', async () => {
    const fixture = await createRichTextHost();
    try {
      const toolbar = fixture.nativeElement.querySelector('[role="toolbar"]') as HTMLElement;
      const controls = Array.from(toolbar.querySelectorAll('button, select')) as HTMLElement[];
      const undo = toolbar.querySelector('[aria-label="Undo"]') as HTMLButtonElement;
      const increaseIndent = toolbar.querySelector('[aria-label="Increase Indent"]') as HTMLButtonElement;

      expect(controls.filter((control) => control.tabIndex === 0)).toEqual([undo]);
      undo.focus();
      undo.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));

      expect(document.activeElement).toBe(increaseIndent);
      expect(controls.filter((control) => control.tabIndex === 0)).toEqual([increaseIndent]);
      increaseIndent.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
      expect(document.activeElement).toBe(undo);
    } finally {
      fixture.destroy();
    }
  });

  it('moves focus from the editor to the current toolbar tab stop on Escape', async () => {
    const fixture = await createRichTextHost();
    try {
      const editor = fixture.nativeElement.querySelector('[contenteditable="true"]') as HTMLElement;
      const bold = fixture.nativeElement.querySelector('[aria-label="Bold"]') as HTMLButtonElement;
      bold.focus();
      editor.focus();

      const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
      editor.dispatchEvent(escape);

      expect(escape.defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(bold);
    } finally {
      fixture.destroy();
    }
  });

  it('applies bold to selected editor text and persists the formatted value', async () => {
    const fixture = await createRichTextHost(false, '<p>Selected case text</p>');
    try {
      const view = fixture.componentInstance.editor.view;
      let textPosition: number | undefined;
      view.state.doc.descendants((node, position) => {
        if (node.isText && node.text?.includes('Selected case text')) {
          textPosition = position;
          return false;
        }
        return true;
      });
      expect(textPosition).toBeDefined();
      view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, textPosition!, textPosition! + 'Selected case text'.length)));

      const bold = fixture.nativeElement.querySelector('[aria-label="Bold"]') as HTMLButtonElement;
      bold.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
      bold.click();
      fixture.detectChanges();
      await fixture.whenStable();

      const editor = fixture.nativeElement.querySelector('[contenteditable="true"]') as HTMLElement;
      expect(editor.querySelector('p > b, p > strong')?.textContent).toBe('Selected case text');
      const persisted = new DOMParser().parseFromString(fixture.componentInstance.formGroup.get('notes').value as string, 'text/html');
      expect(persisted.body.querySelector('p > b, p > strong')?.textContent).toBe('Selected case text');
      expect(bold.getAttribute('aria-keyshortcuts')).toBe('Control+B');
      expect(bold.getAttribute('aria-pressed')).toBe('true');
    } finally {
      fixture.destroy();
    }
  });

  it('applies the selected heading level to the current editor block', async () => {
    const fixture = await createRichTextHost(false, '<p>Case heading</p>');
    try {
      const heading = fixture.nativeElement.querySelector('[aria-label="Heading"]') as HTMLButtonElement;
      heading.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
      heading.click();
      fixture.detectChanges();

      const level = fixture.nativeElement.querySelector('.ccd-rich-text-area__heading-level select') as HTMLSelectElement;
      expect(level).not.toBeNull();
      level.value = '2';
      level.dispatchEvent(new Event('change', { bubbles: true }));
      fixture.detectChanges();
      await fixture.whenStable();

      const editor = fixture.nativeElement.querySelector('[contenteditable="true"]') as HTMLElement;
      expect(editor.querySelector('h2')?.textContent).toBe('Case heading');
      expect(fixture.componentInstance.formGroup.get('notes').value).toContain('<h2>Case heading</h2>');
    } finally {
      fixture.destroy();
    }
  });

  it('toggles a selected paragraph between the default heading and paragraph formats', async () => {
    const fixture = await createRichTextHost(false, '<p>Case heading</p>');
    try {
      selectText(fixture, 'Case heading');
      clickToolbar(fixture, 'Heading');
      fixture.detectChanges();
      await fixture.whenStable();
      expect(fixture.componentInstance.formGroup.get('notes').value).toContain('<h3>Case heading</h3>');
      expect(fixture.nativeElement.querySelector('[aria-label="Heading"]')?.getAttribute('aria-pressed')).toBe('true');

      clickToolbar(fixture, 'Heading');
      fixture.detectChanges();
      await fixture.whenStable();
      expect(fixture.componentInstance.formGroup.get('notes').value).toContain('<p>Case heading</p>');
      expect(fixture.nativeElement.querySelector('[aria-label="Heading"]')?.getAttribute('aria-pressed')).toBe('false');
    } finally {
      fixture.destroy();
    }
  });

  it('converts a selected heading to a paragraph and removes its heading markup', async () => {
    const fixture = await createRichTextHost(false, '<h1>Case heading</h1>');
    try {
      selectText(fixture, 'Case heading');
      clickToolbar(fixture, 'Paragraph');
      fixture.detectChanges();
      await fixture.whenStable();

      const editor = fixture.nativeElement.querySelector('[contenteditable="true"]') as HTMLElement;
      expect(editor.querySelector('p')?.textContent).toBe('Case heading');
      expect(editor.querySelector('h1, h2, h3')).toBeNull();
      expect(fixture.componentInstance.formGroup.get('notes').value).toContain('<p>Case heading</p>');
    } finally {
      fixture.destroy();
    }
  });

  it('changes an ordered list from letters to Roman numerals without losing its item', async () => {
    const fixture = await createRichTextHost();
    try {
      fixture.changeDetectorRef.detach();
      fixture.componentInstance.editor.setContent('<ol type="a"><li><p>First item</p></li></ol>');
      await fixture.whenStable();
      selectText(fixture, 'First item');
      const listStyle = fixture.nativeElement.querySelector('.ccd-rich-text-area__list-style-select') as HTMLSelectElement;
      await updateSelect(listStyle, 'ordered_roman');
      await fixture.whenStable();

      const editor = fixture.nativeElement.querySelector('[contenteditable="true"]') as HTMLElement;
      expect(editor.querySelector('ol')?.getAttribute('type')).toBe('i');
      expect(editor.querySelector('ol > li')?.textContent).toBe('First item');
      expect(fixture.componentInstance.formGroup.get('notes').value).toContain('First item');
      expect(listStyle.value).toBe('ordered_roman');
    } finally {
      fixture.destroy();
    }
  });

  it('changes an ordered list to a bullet list and then removes list formatting', async () => {
    const fixture = await createRichTextHost();
    try {
      fixture.changeDetectorRef.detach();
      fixture.componentInstance.editor.setContent('<ol><li><p>First item</p></li></ol>');
      await fixture.whenStable();
      selectText(fixture, 'First item');
      clickToolbar(fixture, 'Bullet List');
      await fixture.whenStable();
      expect((fixture.nativeElement.querySelector('[contenteditable="true"]') as HTMLElement).querySelector('ul > li')?.textContent).toBe('First item');

      clickToolbar(fixture, 'Bullet List');
      await fixture.whenStable();
      const editor = fixture.nativeElement.querySelector('[contenteditable="true"]') as HTMLElement;
      expect(editor.querySelector('ol, ul')).toBeNull();
      expect(fixture.componentInstance.formGroup.get('notes').value).toContain('<p>First item</p>');
    } finally {
      fixture.destroy();
    }
  });

  it('keeps heading formatting when a selected heading is converted to an ordered list', async () => {
    const fixture = await createRichTextHost(false, '<h1>Heading item</h1>');
    try {
      selectText(fixture, 'Heading item');
      clickToolbar(fixture, 'Numbered List');
      fixture.detectChanges();
      await fixture.whenStable();

      const editor = fixture.nativeElement.querySelector('[contenteditable="true"]') as HTMLElement;
      expect(editor.querySelector('ol > li > h1')?.textContent).toBe('Heading item');
      expect(fixture.componentInstance.formGroup.get('notes').value).toContain('<ol><li><h1>Heading item</h1></li></ol>');
    } finally {
      fixture.destroy();
    }
  });

  it('initializes legacy semantic HTML with Docmosis markup and rendered emphasis', async () => {
    const fixture = await createRichTextHost(false, '<p><strong><em>Initial value</em></strong></p>');
    try {
      await fixture.whenStable();
      expect(fixture.componentInstance.formGroup.get('notes').value)
        .toBe('<p><b><i>Initial value</i></b></p>');

      const editor = fixture.nativeElement.querySelector('[contenteditable="true"]') as HTMLElement;
      const bold = editor.querySelector('b') as HTMLElement;
      const italic = editor.querySelector('i') as HTMLElement;
      expect(bold.textContent).toBe('Initial value');
      expect(italic.textContent).toBe('Initial value');
      const weight = getComputedStyle(bold).fontWeight;
      expect(weight === 'bold' || Number(weight) >= 700).toBe(true);
      expect(getComputedStyle(italic).fontStyle).toBe('italic');
    } finally {
      fixture.destroy();
    }
  });

  it('normalizes legacy semantic formatting to the saved Docmosis markup', async () => {
    const fixture = await createRichTextHost(true);
    try {
      fixture.componentInstance.formGroup.get('notes').setValue('<p><strong><em><u>Legacy text</u></em></strong></p>');
      await fixture.whenStable();
      const savedValue = fixture.componentInstance.formGroup.get('notes').value as string;
      expect(savedValue).toContain('<b>');
      expect(savedValue).toContain('<i>');
      expect(savedValue).toContain('<u>Legacy text</u>');
      expect(savedValue).not.toMatch(/<(strong|em)\b/i);
      const editor = fixture.nativeElement.querySelector('[contenteditable="true"]') as HTMLElement;
      expect(editor.textContent).toBe('Legacy text');
      expect(editor.querySelector('strong, b')?.textContent).toBe('Legacy text');
      expect(editor.querySelector('em, i')?.textContent).toBe('Legacy text');
      expect(editor.querySelector('u')?.textContent).toBe('Legacy text');
      const bold = editor.querySelector('strong, b') as HTMLElement;
      const italic = editor.querySelector('em, i') as HTMLElement;
      const fontWeight = getComputedStyle(bold).fontWeight;
      expect(fontWeight === 'bold' || Number(fontWeight) >= 700).toBe(true);
      expect(getComputedStyle(italic).fontStyle).toBe('italic');
    } finally {
      fixture.destroy();
    }
  });

  it('stores an empty string after all editor text is deleted', async () => {
    const fixture = await createRichTextHost(false, '<p>Temporary text</p>');
    try {
      selectText(fixture, 'Temporary text');
      const view = fixture.componentInstance.editor.view;
      view.dispatch(view.state.tr.deleteSelection());
      fixture.detectChanges();
      await fixture.whenStable();

      expect(fixture.componentInstance.formGroup.get('notes').value).toBe('');
      expect((fixture.nativeElement.querySelector('[contenteditable="true"]') as HTMLElement).textContent).toBe('');
    } finally {
      fixture.destroy();
    }
  });

  it('preserves intentional blank paragraphs in the saved form value', async () => {
    const fixture = await createRichTextHost();
    try {
      fixture.componentInstance.editor.setContent('<p>First line</p><p></p><p></p><p>Fourth line</p>');
      fixture.detectChanges();
      await fixture.whenStable();

      expect(fixture.componentInstance.formGroup.get('notes').value)
        .toBe('<p>First line</p><p>&nbsp;</p><p>&nbsp;</p><p>Fourth line</p>');
    } finally {
      fixture.destroy();
    }
  });

  it('rejects an unsafe URL shown as editor text but accepts ordinary Welsh text', async () => {
    const fixture = await createRichTextHost();
    try {
      const control = fixture.componentInstance.formGroup.get('notes');
      control.setValue('<p>&lt;a href="javascript:alert(1)"&gt;unsafe link&lt;/a&gt;</p>');
      fixture.detectChanges();
      await fixture.whenStable();
      expect(control.hasError('unsafeRichText')).toBe(true);

      control.setValue('<p>Mae’r wybodaeth hon yn ddiogel.</p>');
      fixture.detectChanges();
      await fixture.whenStable();
      expect(control.hasError('unsafeRichText')).toBe(false);
      expect(control.value).toContain('Mae’r wybodaeth hon yn ddiogel.');
    } finally {
      fixture.destroy();
    }
  });

  it('pastes a rich URL as plain text without creating link markup', async () => {
    const fixture = await createRichTextHost();
    try {
      const editor = fixture.nativeElement.querySelector('[contenteditable="true"]') as HTMLElement;
      editor.focus();
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/html', '<p><a href="https://example.invalid/path">https://example.invalid/path</a></p>');
      clipboardData.setData('text/plain', 'https://example.invalid/path');
      const paste = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData });
      editor.dispatchEvent(paste);
      fixture.detectChanges();
      await fixture.whenStable();

      const value = fixture.componentInstance.formGroup.get('notes').value as string;
      expect(value.match(/https:\/\/example\.invalid\/path/g)).toHaveLength(1);
      expect(value).not.toMatch(/<a\b|href=/i);
      expect(editor.querySelector('a')).toBeNull();
    } finally {
      fixture.destroy();
    }
  });

  it('pastes nested Word numbered lists with their ordered marker styles into the saved form value', async () => {
    const fixture = await createRichTextHost();
    try {
      const editor = fixture.nativeElement.querySelector('[contenteditable="true"]') as HTMLElement;
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/html', [
        '<style>.MsoListLevel1 { mso-list: l0 level1 lfo1; }</style>',
        '<p class="MsoListParagraph" style="margin-left:36pt;mso-list:l0 level1 lfo1">',
        '<span style="mso-list:Ignore">1.<span>&nbsp;</span></span>First parent</p>',
        '<p class="MsoListParagraph" style="margin-left:72pt;mso-list:l0 level2 lfo1">',
        '<span style="mso-list:Ignore">a.<span>&nbsp;</span></span>First child</p>',
        '<p class="MsoListParagraph" style="margin-left:72pt;mso-list:l0 level2 lfo1">',
        '<span style="mso-list:Ignore">b.<span>&nbsp;</span></span>Second child</p>',
        '<p class="MsoListParagraph" style="margin-left:36pt;mso-list:l0 level1 lfo1">',
        '<span style="mso-list:Ignore">2.<span>&nbsp;</span></span>Second parent</p>'
      ].join(''));

      editor.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData }));
      fixture.detectChanges();
      await fixture.whenStable();

      const rootList = editor.querySelector(':scope > ol');
      const rootItems = rootList?.querySelectorAll(':scope > li');
      const nestedList = rootItems?.[0]?.querySelector(':scope > ol');
      expect(rootItems?.length).toBe(2);
      expect(rootItems?.[0]?.textContent).toContain('First parent');
      expect(rootItems?.[1]?.textContent).toContain('Second parent');
      expect(nestedList?.getAttribute('type')).toBe('a');
      expect(Array.from(nestedList?.querySelectorAll(':scope > li') || []).map((item) => item.textContent?.trim()))
        .toEqual(['First child', 'Second child']);

      const persistedHtml = fixture.componentInstance.formGroup.get('notes').value as string;
      const persisted = new DOMParser().parseFromString(persistedHtml, 'text/html');
      expect(persisted.body.querySelector('ol > li > ol[type="a"] > li + li')?.textContent?.trim()).toBe('Second child');
      expect(persisted.body.textContent).toContain('First parent');
      expect(persisted.body.textContent).toContain('Second parent');
      expect(persisted.body.querySelector('style, .MsoListParagraph, [style*="mso-list"]')).toBeNull();
      expect(persistedHtml).not.toMatch(/MsoListParagraph|mso-list:|<style/i);
    } finally {
      fixture.destroy();
    }
  });

  it('preserves visual nesting when pasted Word list IDs conflict with declared levels', async () => {
    const fixture = await createRichTextHost();
    try {
      const editor = fixture.nativeElement.querySelector('[contenteditable="true"]') as HTMLElement;
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/html', [
        '<p class="MsoListParagraph" style="margin-left:36pt;mso-list:l0 level2 lfo1">',
        '<span style="mso-list:Ignore">&#8226;<span>&nbsp;</span></span>The issues were as follows:</p>',
        '<p class="MsoListParagraph" style="margin-left:72pt;mso-list:l1 level1 lfo2">',
        '<span style="mso-list:Ignore">a.<span>&nbsp;</span></span>First issue</p>',
        '<p class="MsoListParagraph" style="margin-left:72pt;mso-list:l1 level1 lfo2">',
        '<span style="mso-list:Ignore">b.<span>&nbsp;</span></span>Second issue</p>',
        '<p class="MsoListParagraph" style="margin-left:72pt;mso-list:l1 level1 lfo2">',
        '<span style="mso-list:Ignore">c.<span>&nbsp;</span></span>Contact issue</p>',
        '<p class="MsoListParagraph" style="margin-left:108pt;mso-list:l1 level2 lfo2">',
        '<span style="mso-list:Ignore">i.<span>&nbsp;</span></span>Overnight stays</p>',
        '<p class="MsoListParagraph" style="margin-left:108pt;mso-list:l1 level2 lfo2">',
        '<span style="mso-list:Ignore">ii.<span>&nbsp;</span></span>Supervised contact</p>',
        '<p class="MsoListParagraph" style="margin-left:72pt;mso-list:l1 level1 lfo2">',
        '<span style="mso-list:Ignore">d.<span>&nbsp;</span></span>Education</p>',
        '<p class="MsoListParagraph" style="margin-left:36pt;mso-list:l0 level2 lfo1">',
        '<span style="mso-list:Ignore">&#8226;<span>&nbsp;</span></span>The court is satisfied</p>'
      ].join(''));

      editor.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData }));
      fixture.detectChanges();
      await fixture.whenStable();

      const rootList = editor.querySelector(':scope > ul');
      const bulletItems = rootList?.querySelectorAll(':scope > li');
      const letteredList = bulletItems?.[0]?.querySelector(':scope > ol[type="a"]');
      const romanList = letteredList?.querySelector(':scope > li:nth-child(3) > ol[type="i"]');
      expect(bulletItems?.length).toBe(2);
      expect(Array.from(letteredList?.children || []).map((item) => item.firstChild?.textContent?.trim()))
        .toEqual(['First issue', 'Second issue', 'Contact issue', 'Education']);
      expect(Array.from(romanList?.children || []).map((item) => item.textContent?.trim()))
        .toEqual(['Overnight stays', 'Supervised contact']);
      expect(editor.querySelector(':scope > ol')).toBeNull();

      const persisted = new DOMParser().parseFromString(
        fixture.componentInstance.formGroup.get('notes').value as string, 'text/html'
      );
      const persistedRomanItems = persisted.body.querySelectorAll(
        'ul > li > ol[type="a"] > li:nth-child(3) > ol[type="i"] > li'
      );
      expect(Array.from(persistedRomanItems).map((item) => item.textContent?.trim()))
        .toEqual(['Overnight stays', 'Supervised contact']);
    } finally {
      fixture.destroy();
    }
  });

  it('pastes Word table rows as readable rich text while keeping supported emphasis and removing Word markup', async () => {
    const fixture = await createRichTextHost();
    try {
      const editor = fixture.nativeElement.querySelector('[contenteditable="true"]') as HTMLElement;
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/html', [
        '<style>.MsoTableGrid { border-collapse: collapse; mso-table-lspace: 0pt; }</style>',
        '<table class="MsoTableGrid" style="border-collapse:collapse;mso-table-rspace:0pt">',
        '<tbody>',
        '<tr><td><p class="MsoNormal"><b>Case number</b></p></td><td><p class="MsoNormal">12345678</p></td></tr>',
        '<tr><td><p class="MsoNormal">Case title</p></td><td><p class="MsoNormal">Safety review</p></td></tr>',
        '</tbody></table>'
      ].join(''));

      editor.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData }));
      fixture.detectChanges();
      await fixture.whenStable();

      const renderedRows = Array.from(editor.querySelectorAll(':scope > p'));
      expect(renderedRows).toHaveLength(2);
      expect(renderedRows.map((row) => row.textContent)).toEqual([
        `Case number${'\u00a0'.repeat(12)}12345678`,
        `Case title${'\u00a0'.repeat(12)}Safety review`
      ]);
      expect(renderedRows[0].querySelector('b, strong')?.textContent).toBe('Case number');

      const persistedHtml = fixture.componentInstance.formGroup.get('notes').value as string;
      const persisted = new DOMParser().parseFromString(persistedHtml, 'text/html');
      const persistedRows = Array.from(persisted.body.querySelectorAll('p'));
      expect(persistedRows.map((row) => row.textContent)).toEqual([
        `Case number${'\u00a0'.repeat(12)}12345678`,
        `Case title${'\u00a0'.repeat(12)}Safety review`
      ]);
      expect(persistedRows[0].querySelector('b, strong')?.textContent).toBe('Case number');
      expect(persisted.body.querySelector('table, style, .MsoNormal, .MsoTableGrid')).toBeNull();
      expect(persistedHtml).not.toMatch(/MsoNormal|MsoTableGrid|mso-table|<table|<style/i);
    } finally {
      fixture.destroy();
    }
  });
});
