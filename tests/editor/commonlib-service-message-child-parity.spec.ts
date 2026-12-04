import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Pipe, PipeTransform } from '@angular/core';
import {
  ServiceMessageComponent,
  ServiceMessages
} from '@hmcts/rpx-xui-core-lib/ui/service-messages';
import { afterEach, describe, expect, it, vi } from 'vitest';

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslationPipe implements PipeTransform {
  transform(value: string): string { return value; }
}

describe('CommonLib service-message child parity', () => {
  let fixture: ComponentFixture<ServiceMessageComponent> | undefined;

  afterEach(() => {
    fixture?.destroy();
    fixture = undefined;
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  async function renderMessage() {
    await TestBed.configureTestingModule({
      declarations: [ServiceMessageComponent, TranslationPipe]
    }).compileComponents();

    fixture = TestBed.createComponent(ServiceMessageComponent);
    return fixture;
  }

  it('sanitizes dangerous HTML with Angular while preserving safe markup', async () => {
    const rendered = await renderMessage();
    const input = '<p>Safe</p><script>alert(1)</script><img src="x" onerror="alert(2)">' +
      '<a href="javascript:alert(3)">link</a>';
    const warnings = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const result = rendered.componentInstance.sanitizeHtml(input);

    expect(result).toContain('<p>Safe</p>');
    expect(result).not.toContain('<script');
    expect(result).not.toContain('onerror');
    expect(result).not.toContain('href="javascript:');
    expect(result).toContain('href="unsafe:javascript:');
    expect(warnings).toHaveBeenCalledTimes(2);
    expect(warnings.mock.calls.map(([message]) => String(message))).toEqual(expect.arrayContaining([
      expect.stringContaining('sanitizing unsafe URL value javascript:alert(3)'),
      expect.stringContaining('sanitizing HTML stripped some content')
    ]));
  });

  it('renders sanitized rich text and emits the exact message object when hidden', async () => {
    const rendered = await renderMessage();
    const message: ServiceMessages = {
      index: 42,
      roles: 'caseworker-probate',
      message_en: '<strong>Safe</strong><img src="x" onerror="alert(1)">',
      message_cy: 'Diogel'
    };
    const emitted: ServiceMessages[] = [];
    const warnings = vi.spyOn(console, 'warn').mockImplementation(() => {});
    rendered.componentInstance.message_en = message.message_en;
    rendered.componentInstance.message_cy = message.message_cy;
    rendered.componentInstance.key = message;
    rendered.componentInstance.hideMessage.subscribe(value => emitted.push(value));
    rendered.detectChanges();

    const englishHeading = rendered.nativeElement.querySelector('h2') as HTMLElement;
    expect(englishHeading.innerHTML).toContain('<strong>Safe</strong>');
    expect(englishHeading.innerHTML).not.toContain('onerror');

    const hideButton = rendered.nativeElement.querySelector('button.service-message-action') as HTMLButtonElement;
    hideButton.click();

    expect(emitted).toHaveLength(1);
    expect(emitted[0]).toBe(message);
    expect(warnings.mock.calls.length).toBeGreaterThan(0);
    expect(warnings.mock.calls.every(([warning]) =>
      String(warning).includes('sanitizing HTML stripped some content'))).toBe(true);
  });

  it('normalizes nullish message content to an empty string', async () => {
    const rendered = await renderMessage();

    expect(rendered.componentInstance.sanitizeHtml(null)).toBe('');
    expect(rendered.componentInstance.sanitizeHtml(undefined)).toBe('');
  });
});
