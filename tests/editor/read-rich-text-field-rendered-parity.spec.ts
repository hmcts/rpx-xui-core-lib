import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormGroup } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { ReadRichTextAreaFieldComponent } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { afterEach, describe, expect, it } from 'vitest';

const fieldId = 'ReadOnlyRichText';
const fieldType = { id: 'RichTextArea', type: 'RichTextArea' } as CaseField['field_type'];

function richTextField(value: string): CaseField {
  return Object.assign(new CaseField(), {
    id: fieldId,
    label: 'Rich text',
    display_context: 'OPTIONAL',
    field_type: fieldType,
    value
  });
}

@Component({
  selector: 'test-read-rich-text-host',
  standalone: false,
  template: '<ccd-read-rich-text-area-field [caseField]="caseField" [formGroup]="formGroup"></ccd-read-rich-text-area-field>'
})
class ReadRichTextHost {
  public caseField = richTextField('');
  public formGroup = new FormGroup({});
}

let fixture: ComponentFixture<ReadRichTextHost> | undefined;

async function mount(value: string): Promise<HTMLElement> {
  await TestBed.configureTestingModule({
    declarations: [ReadRichTextAreaFieldComponent, ReadRichTextHost]
  }).compileComponents();

  fixture = TestBed.createComponent(ReadRichTextHost);
  fixture.componentInstance.caseField = richTextField(value);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture.debugElement.query(By.css('.ccd-rich-text-area-read')).nativeElement as HTMLElement;
}

export const registered = true;

describe('Toolkit ReadRichTextArea rendered parity', () => {
  afterEach(() => {
    fixture?.destroy();
    fixture = undefined;
    TestBed.resetTestingModule();
  });

  it('renders supplied rich text HTML through the public read field', async () => {
    const output = await mount('<p><strong>Hello</strong> <em>world</em></p>');

    expect(output.innerHTML).toContain('<strong>Hello</strong>');
    expect(output.innerHTML).toContain('<em>world</em>');
  });

  it('renders indentation, nested lists and matching read typography', async () => {
    const output = await mount('<p><strong>Heading</strong></p><p data-indent="2">Indented text</p>' +
      '<ul><li><p>First item</p><ul><li><p>Nested item</p></li></ul></li></ul>');
    const boldText = output.querySelector('strong') as HTMLElement;
    const indentedText = output.querySelector('.ccd-rich-text-indent-2') as HTMLElement;
    const listItem = output.querySelector('li') as HTMLElement;
    const listParagraph = output.querySelector('li > p') as HTMLElement;
    const nestedList = output.querySelector('li > ul') as HTMLElement;

    expect(getComputedStyle(boldText).fontWeight).toBe('700');
    expect(indentedText).not.toBeNull();
    expect(getComputedStyle(indentedText).marginLeft).toBe('80px');
    expect(getComputedStyle(listItem).marginBottom).toBe('5px');
    expect(getComputedStyle(listParagraph).margin).toBe('0px');
    expect(getComputedStyle(nestedList).marginTop).toBe('5px');
  });

  it('preserves lettered, Roman and continued list numbering', async () => {
    const output = await mount('<p>the child[ren] [was] / [were] present</p>' +
      '<ol type="a"><li><p>Lettered item</p></li></ol>' +
      '<ol type="i"><li><p>Roman item</p></li></ol>' +
      '<ol type="a" start="3" data-indent="1"><li><p>Third alternative</p></li>' +
      '<li><p>Fourth alternative</p></li></ol>');
    const letteredList = output.querySelector('ol[type="a"]') as HTMLOListElement;
    const romanList = output.querySelector('ol[type="i"]') as HTMLOListElement;
    const continuedList = output.querySelector('ol[type="a"][start="3"]') as HTMLOListElement;

    expect(letteredList).not.toBeNull();
    expect(romanList).not.toBeNull();
    expect(getComputedStyle(letteredList).listStyleType).toBe('lower-alpha');
    expect(getComputedStyle(romanList).listStyleType).toBe('lower-roman');
    expect(continuedList.start).toBe(3);
    expect(continuedList.classList).toContain('ccd-rich-text-indent-1');
    expect(getComputedStyle(continuedList).marginLeft).toBe('40px');
    expect(output.textContent).toContain('Third alternativeFourth alternative');
    expect(output.textContent).toContain('the child[ren] [was] / [were] present');
  });

  it('keeps empty paragraphs as rendered blank lines', async () => {
    const output = await mount('<p>First line</p><p></p><p></p><p>Fourth line</p>');
    const emptyParagraphs = Array.from(output.querySelectorAll('p:empty'));

    expect(emptyParagraphs).toHaveLength(2);
    emptyParagraphs.forEach((paragraph) => {
      expect(getComputedStyle(paragraph, '::before').content).toContain('\u00a0');
    });
  });

  it('drops unsupported ordered-list styles while retaining the list content', async () => {
    const output = await mount('<ol type="A"><li><p>Item</p></li></ol>');
    const list = output.querySelector('ol') as HTMLOListElement;

    expect(list).not.toBeNull();
    expect(list.hasAttribute('type')).toBe(false);
    expect(list.textContent).toContain('Item');
  });

  it('sanitizes unsafe markup and attributes while preserving safe text and emphasis', async () => {
    const output = await mount('<p onclick="alert(1)">Safe <strong onmouseover="alert(2)">text</strong></p>' +
      '<a href="javascript:alert(3)">unsafe link</a><img src="x" onerror="alert(4)">' +
      '<script>alert(5)</script><iframe srcdoc="<script>alert(6)</script>"></iframe>' +
      '<svg onload="alert(7)"><script>alert(8)</script></svg>');

    expect(output.innerHTML).toContain('<p>Safe <strong>text</strong></p>');
    expect(output.textContent).toContain('unsafe link');
    expect(output.innerHTML).not.toContain('<a');
    expect(output.innerHTML).not.toContain('<script>');
    expect(output.innerHTML).not.toContain('onerror');
    expect(output.innerHTML).not.toContain('onclick');
    expect(output.innerHTML).not.toContain('<iframe');
    expect(output.innerHTML).not.toContain('<svg');
    expect(output.innerHTML).not.toContain('javascript:');
  });

  it('registers the supplied readonly value in the form group', async () => {
    const value = '<p>Registered rich text</p>';
    await mount(value);

    expect(fixture?.componentInstance.formGroup.get(fieldId)?.value).toBe(value);
  });
});
