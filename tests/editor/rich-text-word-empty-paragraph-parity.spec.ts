import { afterEach, describe, expect, it } from 'vitest';
import { createRichTextHost } from './rich-text-host';

export const registered = true;

type RichTextFixture = Awaited<ReturnType<typeof createRichTextHost>>;
let activeFixture: RichTextFixture | undefined;

afterEach(() => {
  if (activeFixture) {
    activeFixture.destroy();
    activeFixture.nativeElement.remove();
    activeFixture = undefined;
  }
});

describe('Rich text Word empty paragraph parity', () => {
  it('preserves repeated empty paragraphs from pasted Word content', async () => {
    const fixture = await createRichTextHost();
    activeFixture = fixture;

    const value = fixture.componentInstance.normalisePastedHtml(`
      <p>Contact details</p>
      <div><p>&nbsp;</p></div>
      <div><p>\u200b</p></div>
      <div><p>&nbsp;</p></div>
      <p>Objective</p>`);
    const document = new DOMParser().parseFromString(value, 'text/html');
    const emptyParagraphs = Array.from(document.querySelectorAll('p'))
      .filter(paragraph => !(paragraph.textContent || '').replace(/\u00a0/g, ' ').trim());

    expect(emptyParagraphs).toHaveLength(3);
    expect(Array.from(document.querySelectorAll('p')).map(paragraph => paragraph.textContent?.trim()))
      .toEqual(['Contact details', '', '', '', 'Objective']);
  });
});
