import { describe, expect, it } from 'vitest';
import { createRichTextHost } from './rich-text-host';

export const registered = true;
describe('Rich text migration contract', () => {
  it('renders the real editable control and formatting toolbar', async () => {
    const fixture = await createRichTextHost();
    expect(fixture.nativeElement.querySelector('[contenteditable=true]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[aria-label="Numbered List"]')).not.toBeNull();
    fixture.destroy();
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
});
