import { afterEach, describe, expect, it, vi } from 'vitest';
import { TextSelection } from 'prosemirror-state';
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

describe('Rich text Word heading parity', () => {
  it('converts an Objective paragraph with a bottom border into a bold section label and divider', async () => {
    const fixture = await createRichTextHost();
    activeFixture = fixture;
    const value = fixture.componentInstance.normalisePastedHtml(`
      <html><body>
        <p class="MsoTitle">ANEELA MOHAN</p>
        <p style="text-transform: uppercase; border-bottom: solid #bfbfbf 1pt">Objective</p>
        <p>Resume objective text</p>
      </body></html>`);

    expect(value).toContain('<h1>ANEELA MOHAN</h1>');
    expect(value).toContain('<p><b>OBJECTIVE</b></p><hr>');
    expect(value).not.toMatch(/MsoTitle|style=/i);
  });

  it('converts an empty bordered Word paragraph into a section divider', async () => {
    const fixture = await createRichTextHost();
    activeFixture = fixture;
    const value = fixture.componentInstance.normalisePastedHtml(`
      <p>OBJECTIVE</p>
      <p style="border-bottom: solid #bfbfbf 1pt;">&nbsp;</p>
      <p>Resume objective text</p>`);
    const document = new DOMParser().parseFromString(value, 'text/html');

    expect(document.querySelector('p')?.innerHTML).toBe('<b>OBJECTIVE</b>');
    expect(document.querySelectorAll('hr')).toHaveLength(1);
    expect(Array.from(document.querySelectorAll('p')).map((paragraph) => paragraph.textContent))
      .toEqual(['OBJECTIVE', 'Resume objective text']);
    expect(value).not.toContain('<p></p>');
  });

  it('converts implicit Word heading styles without bold and exposes heading toolbar state', async () => {
    const fixture = await createRichTextHost();
    activeFixture = fixture;
    const value = fixture.componentInstance.normalisePastedHtml(`
      <html><body>
        <p class="MsoNormal"><span class="Heading2Char">Parental responsibility</span></p>
        <p>Regular paragraph text</p>
        <p class="Heading2">Other recitals</p>
      </body></html>`);
    const document = new DOMParser().parseFromString(value, 'text/html');
    const headings = Array.from(document.querySelectorAll('h2'));

    expect(headings.map(heading => heading.textContent)).toEqual(['Parental responsibility', 'Other recitals']);
    expect(document.querySelector('h2 strong, h2 b')).toBeNull();
    expect(Array.from(document.querySelectorAll('p')).find(paragraph => paragraph.textContent === 'Regular paragraph text')?.querySelector('strong, b')).toBeNull();

    fixture.componentInstance.editor.setContent(value);
    const view = fixture.componentInstance.editor.view;
    let selectedTextPosition: number | undefined;
    view.state.doc.descendants((node, position) => {
      if (node.isText && node.text?.includes('Parental responsibility')) {
        selectedTextPosition = position + node.text.indexOf('Parental responsibility');
        return false;
      }
      return true;
    });
    expect(selectedTextPosition).toBeDefined();
    view.dispatch(view.state.tr.setSelection(TextSelection.create(
      view.state.doc,
      selectedTextPosition!,
      selectedTextPosition! + 'Parental responsibility'.length
    )));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(Array.from(fixture.nativeElement.querySelectorAll('.ProseMirror h2')).map((heading: HTMLElement) => heading.textContent)).toEqual(['Parental responsibility', 'Other recitals']);
    expect(fixture.nativeElement.querySelector('[aria-label="Bold"]')?.getAttribute('aria-pressed')).toBe('false');
    await vi.waitFor(() => {
      expect(fixture.nativeElement.querySelector('[aria-label="Heading"]')?.getAttribute('aria-pressed')).toBe('true');
    });
  });

  it('retains explicit bold formatting on CSS-styled Word headings', async () => {
    const fixture = await createRichTextHost();
    activeFixture = fixture;
    const value = fixture.componentInstance.normalisePastedHtml(`
      <html><head>
        <style>
          p.word-heading { font: bold 12pt Times; }
          p.word-body { font: 12pt Times; }
          p.heading-marker { font: bold 12pt Times; }
        </style>
      </head><body>
        <p class="word-heading">Parental responsibility</p>
        <p class="word-body">Regular paragraph text</p>
        <p class="word-heading">Other recitals</p>
        <p class="heading-marker">This class name is not a Word heading</p>
      </body></html>`);
    const document = new DOMParser().parseFromString(value, 'text/html');
    expect(document.querySelector('h1 > b, h1 > strong')?.textContent).toBe('Parental responsibility');
    expect(Array.from(document.querySelectorAll('h1 > b, h1 > strong')).map(heading => heading.textContent)).toEqual([
      'Parental responsibility',
      'Other recitals'
    ]);
    expect(document.querySelector('p')?.textContent).toBe('Regular paragraph text');
    expect(Array.from(document.querySelectorAll('p')).some(paragraph => paragraph.textContent === 'This class name is not a Word heading')).toBe(true);
    expect(value).not.toMatch(/<style|class=/i);
  });
});
