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

describe('Rich text empty paragraph parity', () => {
  it('keeps an empty rich-text paragraph editable', async () => {
    const fixture = await createRichTextHost();
    activeFixture = fixture;
    const component = fixture.componentInstance;

    component.editor.setContent('<p></p>');
    await fixture.whenStable();

    component.editor.commands.insertText('Typed text').exec();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.formGroup.get('notes').value).toBe('<p>Typed text</p>');
    expect(component.editor.view.state.doc.textContent).toBe('Typed text');
  });
});
