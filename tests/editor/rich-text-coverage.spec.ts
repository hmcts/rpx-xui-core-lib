import { TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';
import { FormValidatorsService } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { createRichTextHost } from './rich-text-host';

export const registered = true;

describe('Rich text editor migrated behavior', () => {
  it('supports toolbar roving focus and refreshes accessible editor state on focus out', async () => {
    const fixture = await createRichTextHost();
    const component = fixture.componentInstance;
    const toolbar = fixture.nativeElement.querySelector('[role="toolbar"]') as HTMLElement;
    const controls = Array.from(toolbar.querySelectorAll('button:not([disabled]), select:not([disabled])')) as HTMLElement[];
    expect(controls.length).toBeGreaterThan(2);

    controls[1].focus();
    const home = new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true });
    controls[1].dispatchEvent(home);
    expect(home.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(controls[0]);
    expect(controls[0].tabIndex).toBe(0);

    const previous = new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true });
    controls[0].dispatchEvent(previous);
    expect(previous.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(controls.at(-1));

    const last = new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true });
    controls[0].dispatchEvent(last);
    expect(document.activeElement).toBe(controls.at(-1));
    const select = controls.find(control => control.tagName === 'SELECT');
    if (select) {
      const selectHome = new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true });
      select.dispatchEvent(selectHome);
      expect(selectHome.defaultPrevented).toBe(false);
    }

    component.caseField.label = '';
    expect(component.toolbarLabel()).toBe('notes formatting options');
    component.richTextAreaControl.setErrors({ invalid: true });
    component.onEditorFocusOut();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(component.richTextAreaControl.touched).toBe(true);
    expect(fixture.nativeElement.querySelector('.ProseMirror').getAttribute('aria-invalid')).toBe('true');

    fixture.destroy();
  });

  it('restores the case field value when a parent form already has a null control', async () => {
    const fixture = await createRichTextHost(true, '<p>Saved case text</p>');

    expect(fixture.componentInstance.formGroup.get('notes').value).toContain('Saved case text');
    expect(fixture.componentInstance.formGroup.get('notes').value).not.toBeNull();

    fixture.destroy();
  });

  it('normalises empty content and retains intentional blank paragraphs beside text', async () => {
    const fixture = await createRichTextHost();
    const component = fixture.componentInstance;

    expect(component.normaliseRichTextValue('')).toBe('');
    expect(component.normaliseRichTextValue('<p><br></p><p>&nbsp;</p>')).toBe('');
    const value = component.normaliseRichTextValue('<p>Decision</p><p></p><p>Reasons</p>');
    expect(value).toContain('Decision');
    expect(value).toContain('Reasons');
    expect(value).toContain('&nbsp;');

    fixture.destroy();
  });

  it('preserves supported Docmosis inline formatting and removes arbitrary markup', async () => {
    const fixture = await createRichTextHost();
    const nestedValue = fixture.componentInstance.normaliseRichTextValue(
      '<p><strong><em><u>Legacy formatted text</u></em></strong></p>'
    );
    expect(nestedValue).toBe('<p><b><i><u>Legacy formatted text</u></i></b></p>');

    const value = fixture.componentInstance.normaliseRichTextValue(
      '<p><strong>Bold</strong> <em>Italic</em> <u>Underlined</u> <a href="https://example.test">link</a></p>'
    );

    expect(value).toContain('<b>Bold</b>');
    expect(value).toContain('<i>Italic</i>');
    expect(value).toContain('<u>Underlined</u>');
    expect(value).toContain('link');
    expect(value).not.toContain('<a');

    fixture.destroy();
  });

  it('converts Word headings, retains independent bold text, and removes executable markup', async () => {
    const fixture = await createRichTextHost();
    const value = fixture.componentInstance.normalisePastedHtml(`
      <style>.MsoHeading1 { mso-outline-level: 1; font-weight: bold }</style>
      <p class="MsoHeading1" onclick="window.__richTextExecuted=true">Heading</p>
      <p><span style="font-weight:700">Important</span></p>
      <script>window.__richTextExecuted=true</script><img src="x" onerror="window.__richTextExecuted=true">
    `);

    expect(value).toContain('<h1>Heading</h1>');
    expect(value).toContain('<b>Important</b>');
    expect(value).not.toMatch(/<script|<img|onclick|onerror|style=|class=/i);
    // This contract proves serialized output; the Playwright paste journey checks browser execution.

    fixture.destroy();
  });

  it('converts Word numbered list paragraphs into a semantic ordered list', async () => {
    const fixture = await createRichTextHost();
    const value = fixture.componentInstance.normalisePastedHtml(`
      <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">1.</span> First</p>
      <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">2.</span> Second</p>
    `);
    const document = new DOMParser().parseFromString(value, 'text/html');

    expect(Array.from(document.querySelectorAll('ol > li')).map(item => item.textContent?.trim())).toEqual(['First', 'Second']);

    fixture.destroy();
  });

  it('preserves Word list nesting and alphabetic markers', async () => {
    const fixture = await createRichTextHost();
    const value = fixture.componentInstance.normalisePastedHtml(`
      <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1;margin-left:36pt"><span style="mso-list:Ignore">1.</span> Parent</p>
      <p class="MsoListParagraph" style="mso-list:l0 level2 lfo1;margin-left:72pt"><span style="mso-list:Ignore">a.</span> Child</p>
    `);
    const document = new DOMParser().parseFromString(value, 'text/html');

    expect(document.querySelector('ol > li > ol[type="a"] > li')?.textContent?.trim()).toBe('Child');
    expect(document.querySelector('ol > li')?.textContent).toContain('Parent');

    fixture.destroy();
  });

  it('maps Word stylesheet headings and list styles while ignoring invalid selectors', async () => {
    const fixture = await createRichTextHost();
    const value = fixture.componentInstance.normalisePastedHtml(`
      <style>
        .MsoHeading2 { mso-outline-level: 2; font-weight: bold }
        .roman-list { list-style-type: lower-roman }
        [invalid { font-weight: bold }
      </style>
      <p class="MsoHeading2">Directions</p>
      <ol class="roman-list"><li><p>Part one</p></li></ol>
    `);
    const document = new DOMParser().parseFromString(value, 'text/html');

    expect(document.querySelector('h2')?.textContent).toBe('Directions');
    expect(document.querySelector('ol')?.getAttribute('type')).toBe('i');
    expect(value).not.toMatch(/<style|class=/i);

    const outlineLevelValue = fixture.componentInstance.normalisePastedHtml(`
      <html>
        <head><style>h2 { mso-outline-level: 2; } p.word-body { font: 12pt Times; }</style></head>
        <body><h2>Contact centre</h2><p class="word-body">Such contact is to be supervised at the contact centre.</p></body>
      </html>`);
    const outlineLevelDocument = new DOMParser().parseFromString(outlineLevelValue, 'text/html');
    expect(outlineLevelDocument.querySelector('h2')?.textContent).toBe('Contact centre');
    expect(outlineLevelDocument.querySelector('p')?.textContent).toBe('Such contact is to be supervised at the contact centre.');
    fixture.componentInstance.editor.setContent(outlineLevelValue);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.ProseMirror h2')?.textContent).toBe('Contact centre');

    fixture.destroy();
  });

  it('normalises Word title, large-font and unsupported heading levels to supported headings', async () => {
    const fixture = await createRichTextHost();
    const value = fixture.componentInstance.normalisePastedHtml(`
      <p class="MsoTitle">Case title</p>
      <p><span style="font-size:24pt">Large section</span></p>
      <p><span style="font-size:26pt">ANEELA MOHAN</span></p>
      <h5 id="legacy-heading">Nested section</h5>
    `);
    const document = new DOMParser().parseFromString(value, 'text/html');

    expect(Array.from(document.body.children).map((element) => element.tagName.toLowerCase())).toEqual(['h1', 'h1', 'h1', 'h3']);
    expect(document.body.textContent).toContain('Case title');
    expect(document.body.textContent).toContain('Large section');
    expect(document.querySelector('h1')?.textContent).toBe('Case title');
    expect(Array.from(document.querySelectorAll('h1')).map((heading) => heading.textContent)).toContain('ANEELA MOHAN');
    expect(document.querySelector('#legacy-heading')).toBeNull();

    fixture.destroy();
  });

  it('converts populated Word table cells and drops blank rows and cells', async () => {
    const fixture = await createRichTextHost();
    const value = fixture.componentInstance.normalisePastedHtml(`
      <table><tbody>
        <tr><td><p>Case number</p><p>Second line</p></td><td><div>123</div></td><td> </td></tr>
        <tr><td></td><th>\u00a0</th></tr>
      </tbody></table>
    `);
    const document = new DOMParser().parseFromString(value, 'text/html');
    const paragraph = document.querySelector('p');

    expect(document.querySelector('table')).toBeNull();
    expect(paragraph?.textContent).toContain('Case number');
    expect(paragraph?.textContent).toContain('Second line');
    expect(paragraph?.textContent).toContain('123');
    expect(paragraph?.querySelectorAll('br')).toHaveLength(1);
    expect(paragraph?.textContent).toContain('\u00a0'.repeat(12));

    fixture.destroy();
  });

  it('converts Roman and bullet Word lists and retains a numeric list start', async () => {
    const fixture = await createRichTextHost();
    const value = fixture.componentInstance.normalisePastedHtml(`
      <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">(iv)</span> Fourth</p>
      <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">(v)</span> Fifth</p>
      <p class="MsoListParagraph" style="mso-list:l1 level1 lfo1"><span style="mso-list:Ignore">•</span> Bullet</p>
      <p class="MsoListParagraph" style="mso-list:l2 level1 lfo1"><span style="mso-list:Ignore">4.</span> Fourth number</p>
    `);
    const document = new DOMParser().parseFromString(value, 'text/html');

    expect(document.querySelector('ol[type="i"]')?.getAttribute('start')).toBeNull();
    expect(Array.from(document.querySelectorAll('ol[type="i"] > li')).map((item) => item.textContent?.trim())).toEqual(['Fourth', 'Fifth']);
    expect(document.querySelector('ul > li')?.textContent?.trim()).toBe('Bullet');
    expect(document.querySelector('ol[start="4"] > li')?.textContent?.trim()).toBe('Fourth number');

    fixture.destroy();
  });

  it('converts Word lists with marker text fallback, interrupted runs and original starts', async () => {
    const fixture = await createRichTextHost();
    const value = fixture.componentInstance.normalisePastedHtml(`
      <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">c.</span> Third</p>
      <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">d.</span> Fourth</p>
      <p>Plain interruption</p>
      <p class="MsoListParagraph" style="mso-list:l1 level1 lfo1"><span style="mso-list:Ignore">27.</span> Twenty-seven</p>
      <p class="MsoListParagraph" style="mso-list:l2 level1 lfo1">• Bullet without a marker span</p>
    `);
    const document = new DOMParser().parseFromString(value, 'text/html');
    const orderedLists = Array.from(document.querySelectorAll('ol'));

    expect(orderedLists).toHaveLength(2);
    expect(orderedLists[0].getAttribute('type')).toBe('a');
    expect(orderedLists[0].getAttribute('start')).toBe('3');
    expect(Array.from(orderedLists[0].querySelectorAll(':scope > li')).map(item => item.textContent?.trim())).toEqual(['Third', 'Fourth']);
    expect(orderedLists[1].getAttribute('start')).toBe('27');
    expect(orderedLists[1].querySelector(':scope > li')?.textContent?.trim()).toBe('Twenty-seven');
    expect(document.querySelector('ul > li')?.textContent?.trim()).toBe('Bullet without a marker span');
    expect(document.body.textContent).toContain('Plain interruption');

    fixture.destroy();
  });

  it('turns Word table columns into readable text and removes empty cells and table markup', async () => {
    const fixture = await createRichTextHost();
    const value = fixture.componentInstance.normalisePastedHtml(
      '<table><tr><td>Case number</td><td>123</td><td> </td></tr></table>'
    );
    const document = new DOMParser().parseFromString(value, 'text/html');

    expect(document.body.textContent).toContain('Case number');
    expect(document.body.textContent).toContain('123');
    expect(document.querySelector('table')).toBeNull();
    expect(document.querySelector('p')).not.toBeNull();

    fixture.destroy();
  });

  it('uses plain-text paste when HTML is absent and leaves an empty clipboard untouched', async () => {
    const fixture = await createRichTextHost();
    const component = fixture.componentInstance;
    const emptyEvent = {
      clipboardData: { getData: () => '' },
      preventDefault: () => { throw new Error('empty paste should not be intercepted'); },
      stopPropagation: () => { throw new Error('empty paste should not be intercepted'); }
    } as unknown as ClipboardEvent;

    expect(component.handleEditorPaste(emptyEvent)).toBe(false);

    const calls: string[] = [];
    const textEvent = {
      clipboardData: { getData: (type: string) => type === 'text/plain' ? 'One\r\nTwo' : '' },
      preventDefault: () => calls.push('prevented'),
      stopPropagation: () => calls.push('stopped')
    } as unknown as ClipboardEvent;

    expect(component.handleEditorPaste(textEvent)).toBe(true);
    expect(calls).toEqual(['prevented', 'stopped']);
    expect(component.richTextAreaControl.value).toContain('One');
    expect(component.richTextAreaControl.value).toContain('Two');
    expect(component.richTextAreaControl.dirty).toBe(true);

    fixture.destroy();
  });

  it('preserves paragraph boundaries when pasting plain text with line breaks', async () => {
    const fixture = await createRichTextHost();
    const component = fixture.componentInstance;
    const event = {
      clipboardData: { getData: (type: string) => type === 'text/plain' ? 'First paragraph\r\nSecond paragraph' : '' },
      preventDefault: () => {},
      stopPropagation: () => {}
    } as unknown as ClipboardEvent;

    expect(component.handleEditorPaste(event)).toBe(true);
    const editor = fixture.nativeElement.querySelector('.ProseMirror') as HTMLElement;
    expect(Array.from(editor.querySelectorAll(':scope > p')).map((paragraph) => paragraph.textContent)).toEqual([
      'First paragraph', 'Second paragraph'
    ]);
    expect(component.richTextAreaControl.value).toContain('<p>First paragraph</p><p>Second paragraph</p>');

    fixture.destroy();
  });

  it('normalises standalone lowercase Markdown references on paste while preserving legal placeholders', async () => {
    const fixture = await createRichTextHost();
    const component = fixture.componentInstance;
    try {
      const htmlValue = component.normalisePastedHtml(
        '<p>[test][hello]</p><p>[DATE][TIME]</p><p>[1][a]</p><p>See [test][hello]</p><p>[test] [hello]</p>'
      );
      const htmlDocument = new DOMParser().parseFromString(htmlValue, 'text/html');
      expect(Array.from(htmlDocument.querySelectorAll('p')).map((paragraph) => paragraph.textContent)).toEqual([
        'test', '[DATE][TIME]', '[1][a]', 'See [test][hello]', '[test] [hello]'
      ]);

      const plainTextEvent = {
        clipboardData: { getData: (type: string) => type === 'text/plain' ? '[test][hello]' : '' },
        preventDefault: () => {},
        stopPropagation: () => {}
      } as unknown as ClipboardEvent;
      expect(component.handleEditorPaste(plainTextEvent)).toBe(true);
      await fixture.whenStable();

      expect(component.richTextAreaControl.value).toBe('<p>test</p>');
      expect((fixture.nativeElement.querySelector('.ProseMirror') as HTMLElement).textContent).toBe('test');
    } finally {
      fixture.destroy();
    }
  });

  it('preserves adjacent bracketed placeholders when normalising editor values', async () => {
    const fixture = await createRichTextHost();
    const component = fixture.componentInstance;
    component.editor.setContent('<p>Hearing on [DATE][TIME]; paragraph [1][a]</p>');
    await fixture.whenStable();

    expect(component.richTextAreaControl.value).toContain('[DATE][TIME]');
    expect(component.richTextAreaControl.value).toContain('[1][a]');
    expect((fixture.nativeElement.querySelector('.ProseMirror') as HTMLElement).textContent)
      .toBe('Hearing on [DATE][TIME]; paragraph [1][a]');
    fixture.destroy();
  });

  it('normalises standalone lowercase Markdown references while preserving legal placeholders', async () => {
    const fixture = await createRichTextHost();
    const component = fixture.componentInstance;
    const control = component.richTextAreaControl;
    control.setValidators(FormValidatorsService.markDownPatternValidator());
    component.editor.setContent('<p>[test][hello]</p>');
    await fixture.whenStable();

    expect(control.value).toBe('<p>test</p>');
    expect((fixture.nativeElement.querySelector('.ProseMirror') as HTMLElement).textContent).toBe('test');
    expect(control.hasError('markDownPattern')).toBe(false);

    for (const value of ['[DATE][TIME]', '[1][a]', 'Smith v Jones [2023][EWCA] Civ 1', '[test] [hello]', 'See [test][hello]']) {
      component.editor.setContent(`<p>${value}</p>`);
      await fixture.whenStable();
      expect(control.value).toBe(`<p>${value}</p>`);
      expect((fixture.nativeElement.querySelector('.ProseMirror') as HTMLElement).textContent).toBe(value);
    }

    fixture.destroy();
  });

  it('normalises text-only Markdown references only when the clipboard contains the matching definition', async () => {
    const fixture = await createRichTextHost();
    const component = fixture.componentInstance;
    const event = {
      clipboardData: {
        getData: (type: string) => type === 'text/plain'
          ? 'See [Court][court-link].\n\n[court-link]: https://court.example.test'
          : ''
      },
      preventDefault: () => {},
      stopPropagation: () => {}
    } as unknown as ClipboardEvent;

    expect(component.handleEditorPaste(event)).toBe(true);
    expect(component.richTextAreaControl.value).toContain('See Court.');
    expect(component.richTextAreaControl.value).toContain('[court-link]: https://court.example.test');
    fixture.destroy();
  });

  it('keeps the rendered editor in sync when editor-originated values are sanitised', async () => {
    const fixture = await createRichTextHost();
    const component = fixture.componentInstance;
    component.editor.setContent(
      '<p>Keep this <img src="https://example.invalid/pixel.png" alt="tracking image"> ' +
      '<a href="javascript:alert(1)">visible link</a></p>'
    );
    await fixture.whenStable();

    const editor = fixture.nativeElement.querySelector('.ProseMirror') as HTMLElement;
    expect(component.richTextAreaControl.value).not.toContain('<img');
    expect(component.richTextAreaControl.value).not.toContain('javascript:');
    expect(editor.querySelector('img, a[href]')).toBeNull();
    expect(editor.textContent).toContain('Keep this');
    expect(editor.textContent).toContain('visible link');

    component.editor.setContent('<p data-indent="1">\u00a0\u00a0Indented content</p>');
    await fixture.whenStable();
    const savedParagraph = new DOMParser().parseFromString(component.richTextAreaControl.value, 'text/html').querySelector('p')!;
    const renderedParagraph = fixture.nativeElement.querySelector('.ProseMirror p') as HTMLElement;
    expect(savedParagraph.textContent).toBe('Indented content');
    expect(renderedParagraph.textContent).toBe('Indented content');
    expect(renderedParagraph.dataset.indent).toBe('1');

    fixture.destroy();
  });

  it('does not flag ordinary legal placeholders as unsafe markup', async () => {
    const fixture = await createRichTextHost();
    const component = fixture.componentInstance;
    component.richTextAreaControl.setValue(
      '<p>&lt;date on which the order was made&gt; &lt;one of the parties&gt; &lt;form N244&gt; &lt;video evidence&gt;</p>'
    );

    expect(component.richTextAreaControl.hasError('unsafeRichText')).toBe(false);
    fixture.destroy();
  });

  it('keeps inline heading-like spans inside paragraphs during Word paste normalisation', async () => {
    const fixture = await createRichTextHost();
    const component = fixture.componentInstance;
    const normalised = component.normalisePastedHtml(
      '<p>Ordinary paragraph <span class="govuk-heading-s">highlight</span> remains body text</p>' +
      '<p>Ordinary paragraph <span class="word-heading">incidental class</span> remains body text</p>' +
      '<p>Ordinary paragraph <span style="font-size: 26pt">large figure</span> remains body text</p>' +
      '<p style="font-size: 26pt">Ordinary paragraph <span style="font-size: 12pt">body text</span></p>'
    );
    const document = new DOMParser().parseFromString(normalised, 'text/html');

    expect(Array.from(document.body.children).map((element) => element.tagName)).toEqual(['P', 'P', 'P', 'P']);
    expect(document.body.textContent).toContain('highlight');
    expect(document.body.textContent).toContain('incidental class');
    expect(document.body.textContent).toContain('large figure');
    expect(document.body.textContent).toContain('body text');
    fixture.destroy();
  });

  it('applies heading levels only for the supported choices', async () => {
    const fixture = await createRichTextHost();
    const component = fixture.componentInstance;
    component.editor.setContent('<p>Section title</p>');
    component.editor.view.dispatch(component.editor.view.state.tr.setSelection(
      TextSelection.create(component.editor.view.state.doc, 1, 14)
    ));

    const unsupported = { target: { value: '4' } } as unknown as Event;
    component.onHeadingLevelChange(unsupported);
    expect(component.selectedHeadingLevel).toBe(3);

    const supported = { target: { value: '2' } } as unknown as Event;
    component.onHeadingLevelChange(supported);
    expect(component.richTextAreaControl.value).toContain('<h2>Section title</h2>');

    fixture.destroy();
  });

  it('applies toolbar formatting to the selected text and synchronises the form value', async () => {
    const fixture = await createRichTextHost();
    const component = fixture.componentInstance;
    component.editor.setContent('<p>Selected text</p>');
    component.editor.view.dispatch(component.editor.view.state.tr.setSelection(
      TextSelection.create(component.editor.view.state.doc, 1, 14)
    ));

    const event = new Event('click', { bubbles: true, cancelable: true });
    component.executeToolbarCommand(event, 'bold');

    expect(component.richTextAreaControl.value).toContain('<b>Selected text</b>');
    expect(component.richTextAreaControl.dirty).toBe(true);

    fixture.destroy();
  });

  it('supports roving toolbar keyboard focus and ignores modified or non-navigation keys', async () => {
    const fixture = await createRichTextHost();
    const toolbar = fixture.nativeElement.querySelector('[role="toolbar"]') as HTMLElement;
    const controls = Array.from(toolbar.querySelectorAll<HTMLElement>('button, select'));
    const [undo, redo] = controls;
    const send = (target: HTMLElement, key: string, options: KeyboardEventInit = {}) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options });
      target.dispatchEvent(event);
      return event;
    };

    undo.focus();
    expect(send(undo, 'ArrowRight').defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(redo);
    expect([undo.tabIndex, redo.tabIndex]).toEqual([-1, 0]);

    expect(send(redo, 'ArrowLeft', { shiftKey: true }).defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(redo);
    expect(send(redo, 'x').defaultPrevented).toBe(false);

    const last = controls.at(-1);
    expect(send(redo, 'End').defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(last);
    const listStyle = toolbar.querySelector('select') as HTMLSelectElement;
    listStyle.focus();
    send(listStyle, 'Home');
    expect(document.activeElement).toBe(listStyle);
    expect(send(last, 'ArrowRight').defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(undo);

    fixture.destroy();
  });

  it('switches the current list between alpha numbering and bullets without losing items', async () => {
    const fixture = await createRichTextHost();
    const component = fixture.componentInstance;
    component.editor.setContent('<p>First item</p><p>Second item</p>');
    component.editor.view.dispatch(component.editor.view.state.tr.setSelection(
      TextSelection.create(component.editor.view.state.doc, 1, component.editor.view.state.doc.content.size - 1)
    ));
    const selectStyle = (value: string) => component.onListStyleChange({
      target: { value }
    } as unknown as Event);

    selectStyle('ordered_alpha');
    expect(component.currentListStyle()).toBe('ordered_alpha');
    expect(component.richTextAreaControl.value).toContain('<ol type="a">');

    selectStyle('bullet_list');
    expect(component.currentListStyle()).toBe('bullet_list');
    expect(component.richTextAreaControl.value).toContain('<ul>');
    expect(component.richTextAreaControl.value).toContain('First item');
    expect(component.richTextAreaControl.value).toContain('Second item');

    fixture.destroy();
  });

  it('restores the selected list style when the empty option is chosen', async () => {
    const fixture = await createRichTextHost();
    const component = fixture.componentInstance;
    component.editor.setContent('<ol><li><p>First item</p></li></ol>');
    component.editor.view.dispatch(component.editor.view.state.tr.setSelection(
      TextSelection.create(component.editor.view.state.doc, 5)
    ));
    const select = document.createElement('select');
    select.add(new Option('No list', ''));
    select.add(new Option('Numbers', 'ordered_list'));
    select.value = '';

    component.onListStyleChange({ target: select } as unknown as Event);

    expect(select.value).toBe('ordered_list');
    expect(component.richTextAreaControl.value).toContain('First item');

    fixture.destroy();
  });

  it('keeps readable text when pasted stylesheet rules are invalid or non-selector rules', async () => {
    const fixture = await createRichTextHost();
    const value = fixture.componentInstance.normalisePastedHtml(`
      <style>
        @media screen { .heading { font-weight: bold } }
        [invalid { color: red }
        .valid { mso-outline-level: 2; font-weight: bold }
      </style>
      <p class="heading">Ordinary text</p>
      <p class="valid">Heading</p>
    `);

    expect(value).toContain('Ordinary text');
    expect(value).toContain('<h2>Heading</h2>');
    expect(value).not.toMatch(/<style|class=|@media/i);

    fixture.destroy();
  });
});
