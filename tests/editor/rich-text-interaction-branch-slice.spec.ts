import { TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';
import { createRichTextHost } from './rich-text-host';

export const registered = true;

describe('Rich text interaction branch contracts', () => {
  it('honours a paste already claimed by another handler', async () => {
    const fixture = await createRichTextHost(false, '<p>Saved text</p>');
    const event = {
      defaultPrevented: true,
      clipboardData: { getData: () => '<p>Replacement</p>' },
      preventDefault: (): void => undefined,
      stopPropagation: (): void => undefined
    } as unknown as ClipboardEvent;

    fixture.componentInstance.onPaste(event);

    expect(fixture.componentInstance.richTextAreaControl.value).toContain('Saved text');
    expect(fixture.componentInstance.richTextAreaControl.value).not.toContain('Replacement');
    fixture.destroy();
  });

  it('returns focus to the active toolbar control when Escape is pressed in the editor', async () => {
    const fixture = await createRichTextHost();
    const toolbar = fixture.nativeElement.querySelector('[role="toolbar"]') as HTMLElement;
    const controls = Array.from(toolbar.querySelectorAll<HTMLElement>('button, select'));
    const activeControl = controls[1];
    activeControl.focus();

    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    fixture.componentInstance.editor.view.dom.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(activeControl);
    fixture.destroy();
  });

  it('leaves Tab available when the caret is outside a list item', async () => {
    const fixture = await createRichTextHost();
    fixture.componentInstance.editor.setContent('<p>Ordinary paragraph</p>');
    fixture.componentInstance.editor.view.dispatch(fixture.componentInstance.editor.view.state.tr.setSelection(
      TextSelection.create(fixture.componentInstance.editor.view.state.doc, 1)
    ));

    const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    fixture.componentInstance.editor.view.dom.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(fixture.componentInstance.richTextAreaControl.value).toContain('Ordinary paragraph');
    fixture.destroy();
  });

  it('toggles the selected paragraph into a heading and back through the toolbar', async () => {
    const fixture = await createRichTextHost();
    const component = fixture.componentInstance;
    component.editor.setContent('<p>Decision</p>');
    component.editor.view.dispatch(component.editor.view.state.tr.setSelection(
      TextSelection.create(component.editor.view.state.doc, 1)
    ));

    component.executeToolbarCommand(new Event('click', { cancelable: true }), 'heading');
    expect(component.richTextAreaControl.value).toContain('<h3>Decision</h3>');

    component.executeToolbarCommand(new Event('click', { cancelable: true }), 'heading');
    expect(component.richTextAreaControl.value).toContain('<p>Decision</p>');
    fixture.destroy();
  });

  it('converts a fully selected nested list into readable paragraphs', async () => {
    const fixture = await createRichTextHost();
    const component = fixture.componentInstance;
    component.editor.setContent(
      '<ol><li><p>Parent item</p><ol type="a"><li><p>Nested item</p></li></ol></li></ol>'
    );
    const document = component.editor.view.state.doc;
    let firstTextPosition: number | undefined;
    let lastTextEnd: number | undefined;
    document.descendants((node, position) => {
      if (node.isText) {
        firstTextPosition ??= position;
        lastTextEnd = position + node.nodeSize;
      }
    });
    expect(firstTextPosition).toBeDefined();
    expect(lastTextEnd).toBeDefined();
    component.editor.view.dispatch(component.editor.view.state.tr.setSelection(
      TextSelection.create(document, firstTextPosition!, lastTextEnd!)
    ));

    component.executeToolbarCommand(new Event('click', { cancelable: true }), 'paragraph');

    expect(component.richTextAreaControl.value).not.toContain('<ol');
    expect(component.richTextAreaControl.value).toContain('Parent item');
    expect(component.richTextAreaControl.value).toContain('Nested item');
    expect(component.editor.view.state.doc.childCount).toBe(2);
    fixture.destroy();
  });

  it('returns no value for pasted markup with no meaningful content', async () => {
    const fixture = await createRichTextHost();

    expect(fixture.componentInstance.normalisePastedHtml('<p><br></p><p>&nbsp;</p>')).toBe('');

    fixture.destroy();
  });
});
