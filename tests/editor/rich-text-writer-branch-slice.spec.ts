import { TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';
import { createRichTextHost } from './rich-text-host';

export const registered = true;

type RichTextFixture = Awaited<ReturnType<typeof createRichTextHost>>;

function textPosition(fixture: RichTextFixture, text: string, offset = 0): number {
  let position: number | undefined;
  fixture.componentInstance.editor.view.state.doc.descendants((node, nodePosition) => {
    if (node.isText && node.text === text) {
      position = nodePosition + offset;
      return false;
    }
    return true;
  });
  expect(position).toBeDefined();
  return position!;
}

function moveCaret(fixture: RichTextFixture, text: string, offset: number): void {
  const view = fixture.componentInstance.editor.view;
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, textPosition(fixture, text, offset))));
}

async function pressEditorKey(fixture: RichTextFixture, key: string, shiftKey = false): Promise<KeyboardEvent> {
  const editor = fixture.nativeElement.querySelector('.ProseMirror') as HTMLElement;
  const event = new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true });
  editor.dispatchEvent(event);
  fixture.detectChanges(false);
  await fixture.whenStable();
  fixture.detectChanges(false);
  return event;
}

describe('Rich text writer branch contracts', () => {
  it('renumbers a continued lettered list after Enter adds an item before a section heading', async () => {
    const fixture = await createRichTextHost();
    try {
      fixture.componentInstance.editor.setContent(
        '<ol type="a" data-indent="1"><li><p>First pre item</p></li><li><p>Second pre item</p></li></ol>' +
        '<p><strong>Post section</strong></p>' +
        '<ol type="a" start="3" data-indent="1"><li><p>First post item</p></li><li><p>Second post item</p></li></ol>'
      );
      await fixture.whenStable();
      moveCaret(fixture, 'Second pre item', 'Second pre item'.length);

      await pressEditorKey(fixture, 'Enter');
      const editor = fixture.nativeElement.querySelector('.ProseMirror') as HTMLElement;
      const lists = editor.querySelectorAll(':scope > ol');

      expect(lists[0].querySelectorAll(':scope > li')).toHaveLength(3);
      expect(lists[1].getAttribute('start')).toBe('4');
      expect(lists[1].getAttribute('type')).toBe('a');
      expect(lists[1].getAttribute('data-indent')).toBe('1');
      expect(fixture.componentInstance.formGroup.get('notes').value).toContain('start="4"');
    } finally {
      fixture.destroy();
    }
  });

  it('renumbers outer numbered lists across indented lettered clauses without changing the child sequence', async () => {
    const fixture = await createRichTextHost();
    try {
      fixture.componentInstance.editor.setContent(
        '<ol><li><p>Jurisdiction clause</p></li></ol>' +
        '<p><strong>Pre section</strong></p>' +
        '<ol type="a" data-indent="1"><li><p>Pre clause a</p></li><li><p>Pre clause b</p></li></ol>' +
        '<p><strong>Post section</strong></p>' +
        '<ol type="a" start="3" data-indent="1"><li><p>Post clause c</p></li></ol>' +
        '<h3>Child arrangements order</h3>' +
        '<ol start="2"><li><p>Live with clause</p></li></ol>' +
        '<p></p><ol start="3"><li><p>Contact clause</p></li></ol>'
      );
      await fixture.whenStable();
      moveCaret(fixture, 'Jurisdiction clause', 'Jurisdiction clause'.length);

      await pressEditorKey(fixture, 'Enter');
      const editor = fixture.nativeElement.querySelector('.ProseMirror') as HTMLElement;
      const numberedLists = editor.querySelectorAll(':scope > ol:not([type])');
      const letteredLists = editor.querySelectorAll(':scope > ol[type="a"]');

      expect(numberedLists[0].querySelectorAll(':scope > li')).toHaveLength(2);
      expect(Array.from(numberedLists).map((list) => list.getAttribute('start'))).toEqual([null, '3', '4']);
      expect(Array.from(letteredLists).map((list) => list.getAttribute('start'))).toEqual([null, '3']);
    } finally {
      fixture.destroy();
    }
  });

  it('splits a continuation paragraph within a list item when Enter is pressed mid-sentence', async () => {
    const fixture = await createRichTextHost(false, '<ul><li><p>Heading</p><p>Continuation sentence</p></li></ul>');
    try {
      moveCaret(fixture, 'Continuation sentence', 'Continuation '.length);

      const event = await pressEditorKey(fixture, 'Enter');
      const editor = fixture.nativeElement.querySelector('.ProseMirror') as HTMLElement;
      const paragraphs = editor.querySelectorAll('ul > li > p');

      expect(event.defaultPrevented).toBe(true);
      expect(Array.from(paragraphs).map((paragraph) => paragraph.textContent)).toEqual([
        'Heading', 'Continuation ', 'sentence'
      ]);
      expect(fixture.componentInstance.formGroup.get('notes').value).toContain('<p>Continuation </p><p>sentence</p>');
    } finally {
      fixture.destroy();
    }
  });

  it('nests the current ordered-list item with Tab and lifts it back with Shift+Tab', async () => {
    const fixture = await createRichTextHost(false, '<ol><li><p>Parent item</p></li><li><p>Child item</p></li></ol>', false, false);
    try {
      moveCaret(fixture, 'Child item', 2);

      const indentEvent = await pressEditorKey(fixture, 'Tab');
      const editor = fixture.nativeElement.querySelector('.ProseMirror') as HTMLElement;
      expect(indentEvent.defaultPrevented).toBe(true);
      expect(editor.querySelector('ol > li > ol > li > p')?.textContent).toBe('Child item');

      const outdentEvent = await pressEditorKey(fixture, 'Tab', true);
      expect(outdentEvent.defaultPrevented).toBe(true);
      expect(editor.querySelector('ol > li > ol')).toBeNull();
      expect(Array.from(editor.querySelectorAll(':scope > ol > li > p')).map((paragraph) => paragraph.textContent))
        .toEqual(['Parent item', 'Child item']);
    } finally {
      fixture.destroy();
    }
  });
});
