import { afterEach, describe, expect, it } from 'vitest';
import { createRichTextHost } from './rich-text-host';

export const registered = true;

let activeFixture: Awaited<ReturnType<typeof createRichTextHost>> | undefined;

afterEach(() => {
  if (activeFixture) {
    activeFixture.destroy();
    activeFixture.nativeElement.remove();
    activeFixture = undefined;
  }
});

describe('Rich text Word paste normalization parity', () => {
  it('retains supported formatting in Word list HTML', async () => {
    const fixture = await createRichTextHost();
    activeFixture = fixture;
    const value = fixture.componentInstance.normalisePastedHtml(`
      <html><body><div class="WordSection1">
        <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1">
          <span style="mso-list:Ignore">1.<span>&nbsp;&nbsp;</span></span><strong>First item</strong>
        </p>
        <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1">
          <span style="mso-list:Ignore">2.<span>&nbsp;&nbsp;</span></span><em>Second item</em>
        </p>
      </div></body></html>`);
    const document = new DOMParser().parseFromString(value, 'text/html');

    expect(document.querySelector('ol > li > b')?.textContent).toBe('First item');
    expect(document.querySelector('ol > li > i')?.textContent).toBe('Second item');
    expect(value).toContain('<ol>');
    expect(value).toContain('<li><b>First item</b></li>');
    expect(value).toContain('<li><i>Second item</i></li>');
    expect(value).not.toContain('WordSection1');
  });

  it('removes duplicate Word indentation between bullet markers and list text', async () => {
    const fixture = await createRichTextHost();
    activeFixture = fixture;
    const value = fixture.componentInstance.normalisePastedHtml(`
      <ul>
        <li><p style="margin-left: 72pt"><span style="mso-tab-count: 1">&nbsp;&nbsp;&nbsp;&nbsp;</span>Test1</p></li>
        <li><p style="margin-left: 72pt">Test2</p></li>
      </ul>`);
    const document = new DOMParser().parseFromString(value, 'text/html');
    const paragraphs = Array.from(document.querySelectorAll('li > p'));

    expect(paragraphs.map(paragraph => paragraph.textContent?.trim())).toEqual(['Test1', 'Test2']);
    expect(paragraphs.every(paragraph => !paragraph.hasAttribute('data-indent'))).toBe(true);
    expect(value).not.toMatch(/&nbsp;|data-indent|margin-left|mso-tab-count/i);

  });

  it('removes spacing contained in nested Word list markers', async () => {
    const fixture = await createRichTextHost();
    activeFixture = fixture;
    const value = fixture.componentInstance.normalisePastedHtml(`
      <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1">
        <span style="font-family: Symbol"><span style="mso-list: Ignore">&#8226;<span>&nbsp;&nbsp;&nbsp;&nbsp;</span></span></span>Test1
      </p>
      <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1">
        <span style="font-family: Symbol"><span style="mso-list: Ignore">&#8226;<span>&nbsp;&nbsp;&nbsp;&nbsp;</span></span></span>Test2
      </p>`);
    const document = new DOMParser().parseFromString(value, 'text/html');

    expect(Array.from(document.querySelectorAll('ul > li')).map(item => item.textContent?.trim())).toEqual(['Test1', 'Test2']);
    expect(value).toContain('<ul><li>Test1</li><li>Test2</li></ul>');
    expect(value).not.toMatch(/&nbsp;|&#160;|\u00a0/i);
  });

  it('retains supported Word formatting and removes Word layout styling', async () => {
    const fixture = await createRichTextHost();
    activeFixture = fixture;
    const value = fixture.componentInstance.normalisePastedHtml(`
      <html><body>
        <p class="MsoNormal" style="font-weight: 700">Test Bold</p>
        <p class="MsoNormal" style="margin-left: 36pt; border-left: 1pt solid #bfbfbf; font-weight: bold; text-decoration: underline">Test Indent</p>
        <p class="MsoNormal" style="border-left: 1pt solid #bfbfbf">&nbsp;</p>
        <p class="MsoNormal"><span style="font-style: italic">Test Italic</span></p>
        <p class="MsoNormal"><span style="text-decoration: underline">Test Underline</span></p>
      </body></html>`);
    const document = new DOMParser().parseFromString(value, 'text/html');
    const paragraphs = Array.from(document.querySelectorAll('p'));
    const indented = paragraphs.find(paragraph => paragraph.textContent?.trim() === 'Test Indent');

    expect(indented?.getAttribute('data-indent')).toBe('1');
    expect(document.querySelector('b')?.textContent).toBe('Test Bold');
    expect(indented?.querySelector('b')?.textContent).toBe('Test Indent');
    expect(indented?.querySelector('u')?.textContent).toBe('Test Indent');
    expect(document.querySelector('i')?.textContent).toBe('Test Italic');
    expect(paragraphs.find(paragraph => paragraph.textContent?.trim() === 'Test Underline')?.querySelector('u')?.textContent).toBe('Test Underline');
    expect(value).not.toMatch(/MsoNormal|border-left|style=|class=/i);
  });
});
