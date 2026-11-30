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
