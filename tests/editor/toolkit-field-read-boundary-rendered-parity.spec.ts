import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CaseField, FieldType, FormatTranslatorService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
  basicReadComponent,
  FieldReadModule,
  provideCoreMarkdown,
  READ_FIELD_RESOLVER,
  ReadFieldResolver,
  readFieldKind
} from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { of } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';

export const registered = true;

const options = [{ code: 'one', label: 'First choice' }, { code: 'two', label: 'Second choice' }];

function readField(id: string, type: FieldType['type'], value: unknown, properties: Partial<CaseField> = {}): CaseField {
  return Object.assign(new CaseField(), {
    id,
    label: id,
    display_context: 'READONLY',
    field_type: Object.assign(new FieldType(), { id: type, type }),
    ...properties,
    value
  });
}

const boundaryResolver: ReadFieldResolver = {
  resolve(caseField) {
    const component = basicReadComponent(readFieldKind(caseField));
    if (!component) throw new Error(`No basic reader is registered for ${caseField.field_type.type}`);
    return component;
  }
};

@Component({
  imports: [FieldReadModule],
  template: `
    @for (field of fields; track field.id) {
      <div [attr.data-testid]="field.id">
        <ccd-field-read [caseField]="field" />
      </div>
    }
  `
})
class FieldReadBoundaryHost {
  fields: CaseField[] = [];
}

let fixture: ComponentFixture<FieldReadBoundaryHost> | undefined;

async function mount(fields: CaseField[]): Promise<HTMLElement> {
  await TestBed.configureTestingModule({
    imports: [FieldReadBoundaryHost],
    providers: [
      FormatTranslatorService,
      provideRouter([]),
      provideCoreMarkdown(),
      { provide: READ_FIELD_RESOLVER, useValue: boundaryResolver },
      { provide: RpxTranslationService, useValue: { getTranslation$: (phrase: string) => of(phrase) } }
    ]
  }).compileComponents();

  fixture = TestBed.createComponent(FieldReadBoundaryHost);
  fixture.componentInstance.fields = fields;
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

function elementIn(root: HTMLElement, selector: string): HTMLElement {
  const element = root.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`Missing rendered element: ${selector}`);
  return element;
}

function fieldOutput(root: HTMLElement, id: string, reader = 'ccd-field-read'): HTMLElement {
  return elementIn(root, `[data-testid="${id}"] ${reader}`);
}

function text(element: HTMLElement): string {
  return element.textContent?.trim() ?? '';
}

describe('Toolkit rendered field read boundaries', () => {
  afterEach(() => {
    fixture?.destroy();
    fixture = undefined;
    TestBed.resetTestingModule();
  });

  it('formats pence including zero and negative amounts and preserves date and time values', async () => {
    const root = await mount([
      readField('money-positive', 'MoneyGBP', '123456'),
      readField('money-zero', 'MoneyGBP', '0'),
      readField('money-negative', 'MoneyGBP', '-123'),
      readField('date-read', 'Date', '2024-02-29'),
      readField('date-time-read', 'DateTime', '2024-06-15T13:05:09')
    ]);

    expect(text(fieldOutput(root, 'money-positive', 'ccd-read-money-gbp-field'))).toBe('£1,234.56');
    expect(text(fieldOutput(root, 'money-zero', 'ccd-read-money-gbp-field'))).toBe('£0.00');
    expect(text(fieldOutput(root, 'money-negative', 'ccd-read-money-gbp-field'))).toBe('-£1.23');
    expect(text(fieldOutput(root, 'date-read', 'ccd-read-date-field'))).toBe('29 Feb 2024');
    expect(text(fieldOutput(root, 'date-time-read', 'ccd-read-date-field'))).toBe('15 Jun 2024, 1:05:09 PM');
  });

  it('resolves explicit and persisted dynamic codes and formatted multi-selection', async () => {
    const root = await mount([
      readField('dynamic-read', 'DynamicList', 'two', { list_items: options }),
      readField('dynamic-persisted', 'DynamicList', { list_items: options, value: { code: 'one', label: 'Stale label' } }),
      readField('dynamic-multi-read', 'DynamicMultiSelectList', [{ code: 'two', label: 'Stale label' }], { list_items: options }),
      readField('dynamic-multi-formatted', 'DynamicMultiSelectList', null, {
        list_items: options,
        formatted_value: { list_items: options, value: [{ code: 'one', label: 'Stale label' }] }
      })
    ]);

    expect(text(fieldOutput(root, 'dynamic-read', 'ccd-read-dynamic-list-field'))).toBe('Second choice');
    expect(text(fieldOutput(root, 'dynamic-persisted', 'ccd-read-dynamic-list-field'))).toBe('First choice');
    await expect.poll(() => text(fieldOutput(root, 'dynamic-multi-read', 'ccd-read-dynamic-multi-select-list-field')))
      .toBe('Second choice');
    await expect.poll(() => text(fieldOutput(root, 'dynamic-multi-formatted', 'ccd-read-dynamic-multi-select-list-field')))
      .toBe('First choice');
  });

  it('retains supported rich text structure, indentation and ordered-list numbering', async () => {
    const root = await mount([readField('rich-read', 'RichTextArea',
      '<h2>Formatted heading</h2><p data-indent="2"><strong>Important</strong> <em>detail</em></p>' +
      '<ol start="3" type="a"><li>Third item</li></ol>')]);
    const rich = fieldOutput(root, 'rich-read', 'ccd-read-rich-text-area-field');
    const heading = elementIn(rich, 'h2');
    const orderedList = elementIn(rich, 'ol');

    expect(heading.innerText).toBe('Formatted heading');
    expect(heading.getClientRects().length).toBeGreaterThan(0);
    expect(text(elementIn(rich, 'strong'))).toBe('Important');
    expect(text(elementIn(rich, 'em'))).toBe('detail');
    expect(elementIn(rich, 'p').className).toBe('ccd-rich-text-indent-2');
    expect(orderedList.getAttribute('start')).toBe('3');
    expect(orderedList.getAttribute('type')).toBe('a');
    expect(text(elementIn(orderedList, 'li'))).toBe('Third item');
  });

  it('renders plain text literally and preserves text-area line breaks', async () => {
    const root = await mount([
      readField('text-escaped', 'Text', '<strong>Literal content</strong>'),
      readField('textarea-lines', 'TextArea', 'First line\nSecond line')
    ]);
    const literal = fieldOutput(root, 'text-escaped', 'ccd-read-text-field');
    const lines = elementIn(fieldOutput(root, 'textarea-lines', 'ccd-read-text-area-field'), 'span');

    expect(text(literal)).toBe('<strong>Literal content</strong>');
    expect(literal.querySelectorAll('strong')).toHaveLength(0);
    expect(lines.innerText).toBe('First line\nSecond line');
    expect(getComputedStyle(lines).whiteSpace).toBe('pre-wrap');
  });

  it('omits unrenderable money, absent dates and unknown dynamic codes', async () => {
    const root = await mount([
      readField('money-invalid', 'MoneyGBP', 'not-money'),
      readField('money-empty', 'MoneyGBP', null),
      readField('date-empty', 'Date', null),
      readField('dynamic-unknown', 'DynamicList', 'missing', { list_items: options })
    ]);

    for (const [id, reader] of [
      ['money-invalid', 'ccd-read-money-gbp-field'],
      ['money-empty', 'ccd-read-money-gbp-field'],
      ['date-empty', 'ccd-read-date-field'],
      ['dynamic-unknown', 'ccd-read-dynamic-list-field']
    ]) {
      const field = fieldOutput(root, id, reader);
      expect(field.isConnected, id).toBe(true);
      expect(text(field), id).toBe('');
    }
  });

  it('removes forbidden rich markup and attributes while retaining readable text', async () => {
    const testWindow = window as Window & { richTextExecuted?: boolean };
    delete testWindow.richTextExecuted;
    try {
      const root = await mount([readField('rich-unsafe', 'RichTextArea',
        '<p onclick="window.richTextExecuted=true" style="color:red" data-indent="99">Safe remainder</p>' +
        '<script>window.richTextExecuted=true</script><iframe srcdoc="unsafe"></iframe>' +
        '<a href="javascript:window.richTextExecuted=true">Link text</a>')]);
      const rich = fieldOutput(root, 'rich-unsafe', 'ccd-read-rich-text-area-field');

      expect(text(rich)).toBe('Safe remainderLink text');
      expect(rich.querySelectorAll('script, iframe, a, [onclick], [style], [data-indent], [class*="indent"]')).toHaveLength(0);
      expect(text(elementIn(rich, 'p'))).toBe('Safe remainder');
      expect('richTextExecuted' in testWindow).toBe(false);
    } finally {
      delete testWindow.richTextExecuted;
    }
  });
});
