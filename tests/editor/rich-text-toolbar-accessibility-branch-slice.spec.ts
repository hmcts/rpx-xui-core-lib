import { TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';
import { createRichTextHost } from './rich-text-host';

export const registered = true;

describe('Rich text toolbar accessibility branch contracts', () => {
  it('uses the first toolbar control as Escape fallback when no control is the tab stop', async () => {
    const fixture = await createRichTextHost();
    const toolbar = fixture.nativeElement.querySelector('[role="toolbar"]') as HTMLElement;
    const controls = Array.from(toolbar.querySelectorAll<HTMLElement>('button, select'));
    controls.forEach(control => { control.tabIndex = -1; });

    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    fixture.componentInstance.editor.view.dom.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(controls[0]);
    expect(controls[0].tabIndex).toBe(0);
    fixture.destroy();
  });

  it('ignores toolbar focus and modified navigation from non-controls', async () => {
    const fixture = await createRichTextHost();
    const toolbar = fixture.nativeElement.querySelector('[role="toolbar"]') as HTMLElement;
    const controls = Array.from(toolbar.querySelectorAll<HTMLElement>('button, select'));
    const stop = controls.find(control => control.tabIndex === 0)!;
    const nonControl = document.createElement('span');
    toolbar.appendChild(nonControl);
    nonControl.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));

    const event = new KeyboardEvent('keydown', { key: 'ArrowRight', ctrlKey: true, bubbles: true, cancelable: true });
    nonControl.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(controls.filter(control => control.tabIndex === 0)).toEqual([stop]);
    fixture.destroy();
  });

  it('restores bold formatting with the toolbar undo and redo commands', async () => {
    const fixture = await createRichTextHost();
    const component = fixture.componentInstance;
    component.editor.setContent('<p>Decision</p>');
    const document = component.editor.view.state.doc;
    component.editor.view.dispatch(component.editor.view.state.tr.setSelection(
      TextSelection.create(document, 1, 9)
    ));

    component.executeToolbarCommand(new Event('click', { cancelable: true }), 'bold');
    expect(component.richTextAreaControl.value).toContain('<b>Decision</b>');

    component.executeToolbarCommand(new Event('click', { cancelable: true }), 'undo');
    expect(component.richTextAreaControl.value).not.toContain('<b>Decision</b>');

    component.executeToolbarCommand(new Event('click', { cancelable: true }), 'redo');
    expect(component.richTextAreaControl.value).toContain('<b>Decision</b>');
    fixture.destroy();
  });
});
