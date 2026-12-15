import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Pipe, PipeTransform } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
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
    const input = '<p class="notice" title="Notice" aria-label="Service notice" id="removed" style="color:red">' +
      'Safe <b>bold</b></p><a aria-label="Details" class="safe-link" href="/coverage" rel="help" ' +
      'target="_blank" title="Read more" id="removed" onclick="void 0">Details</a>' +
      '<a rel="nofollow" href="/relative">Relative link</a><script>alert(1)</script>' +
      '<img src="x" onerror="alert(2)"><a href="javascript:alert(3)">Unsafe link</a>';
    const warnings = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const result = rendered.componentInstance.sanitizeHtml(input);
    const resultDom = document.createElement('div');
    resultDom.innerHTML = result;

    expect(resultDom.querySelector('p')?.textContent).toBe('Safe bold');
    expect(resultDom.querySelector('p')?.getAttribute('class')).toBe('notice');
    expect(resultDom.querySelector('p')?.getAttribute('title')).toBe('Notice');
    expect(resultDom.querySelector('p')?.getAttribute('aria-label')).toBe('Service notice');
    expect(resultDom.querySelector('p')?.hasAttribute('id')).toBe(false);
    expect(resultDom.querySelector('p')?.hasAttribute('style')).toBe(false);
    expect(resultDom.querySelector('p b')?.textContent).toBe('bold');
    expect(resultDom.querySelector('img')).toBeNull();
    expect(result).not.toContain('<script');
    expect(result).not.toContain('onerror');
    expect(result).not.toContain('onclick');
    expect(result).not.toContain('href="javascript:');
    expect(result).not.toContain('unsafe:javascript:');
    expect(resultDom.querySelector('a[href="/coverage"]')?.textContent).toBe('Details');
    expect(resultDom.querySelector('a[href="/coverage"]')?.getAttribute('aria-label')).toBe('Details');
    expect(resultDom.querySelector('a[href="/coverage"]')?.getAttribute('class')).toBe('safe-link');
    expect(resultDom.querySelector('a[href="/coverage"]')?.getAttribute('target')).toBe('_blank');
    expect(resultDom.querySelector('a[href="/coverage"]')?.getAttribute('title')).toBe('Read more');
    expect(resultDom.querySelector('a[href="/coverage"]')?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(resultDom.querySelector('a[href="/relative"]')?.getAttribute('rel')).toBe('nofollow');
    expect(resultDom.querySelector('a:not([href])')?.textContent).toBe('Unsafe link');
    expect(warnings).toHaveBeenCalledTimes(2);
    expect(warnings.mock.calls.map(([message]) => String(message))).toEqual(expect.arrayContaining([
      expect.stringContaining('sanitizing unsafe URL value javascript:alert(3)'),
      expect.stringContaining('sanitizing HTML stripped some content')
    ]));
  });

  it('retains the complete CommonLib SafeHtml tag allowlist', async () => {
    const rendered = await renderMessage();
    const allowedMarkup = '<a href="/details">a</a><b>b</b><br><div>d</div><em>e</em>' +
      '<h1>1</h1><h2>2</h2><h3>3</h3><h4>4</h4><h5>5</h5><h6>6</h6>' +
      '<li>i</li><ol><li>o</li></ol><p>p</p><span>s</span><strong>strong</strong>' +
      '<u>u</u><ul><li>u</li></ul>';
    const result = rendered.componentInstance.sanitizeHtml(allowedMarkup);
    const resultDom = document.createElement('div');
    resultDom.innerHTML = result;

    expect(Array.from(resultDom.querySelectorAll('*'), element => element.tagName.toLowerCase())).toEqual([
      'a', 'b', 'br', 'div', 'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'li', 'ol', 'li', 'p', 'span', 'strong', 'u', 'ul', 'li'
    ]);
  });

  it('renders sanitized rich text and emits the exact message object when hidden', async () => {
    const rendered = await renderMessage();
    const message: ServiceMessages = {
      index: 42,
      roles: 'caseworker-probate',
      message_en: '<strong>Safe</strong><a href="/coverage">Details</a>' +
        '<a href="javascript:alert(1)">Unsafe link</a><img src="x" onerror="alert(2)">',
      message_cy: '<em>Diogel</em><a href="javascript:alert(3)">Dolen anniogel</a>'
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
    expect(englishHeading.querySelector('a[href="/coverage"]')?.textContent).toBe('Details');
    expect(englishHeading.querySelector('a[href="javascript:alert(1)"]')).toBeNull();
    expect(englishHeading.querySelector('a:not([href])')?.textContent).toBe('Unsafe link');

    const welshHeading = rendered.nativeElement.querySelectorAll('h2')[1] as HTMLElement;
    expect(welshHeading.innerHTML).toContain('<em>Diogel</em>');
    expect(welshHeading.querySelector('a:not([href])')?.textContent).toBe('Dolen anniogel');

    const hideButton = rendered.nativeElement.querySelector('button.service-message-action') as HTMLButtonElement;
    hideButton.click();

    expect(emitted).toHaveLength(1);
    expect(emitted[0]).toBe(message);
    expect(warnings.mock.calls.map(([warning]) => String(warning))).toEqual(expect.arrayContaining([
      expect.stringContaining('sanitizing unsafe URL value javascript:alert(1)'),
      expect.stringContaining('sanitizing unsafe URL value javascript:alert(3)'),
      expect.stringContaining('sanitizing HTML stripped some content')
    ]));
  });

  it('normalizes nullish message content to an empty string', async () => {
    const rendered = await renderMessage();

    expect(rendered.componentInstance.sanitizeHtml(null)).toBe('');
    expect(rendered.componentInstance.sanitizeHtml(undefined)).toBe('');
  });

  it('sanitizes with a server document when the global Node constructor is unavailable', () => {
    const serverDocument = {
      createElement: document.createElement.bind(document),
      createTextNode: document.createTextNode.bind(document),
      createDocumentFragment: document.createDocumentFragment.bind(document)
    } as Document;
    const sanitizer = { sanitize: () => '<p>Server rendered message</p>' } as unknown as DomSanitizer;
    const component = new ServiceMessageComponent(sanitizer, serverDocument);
    let result = '';

    vi.stubGlobal('Node', undefined);
    try {
      result = component.sanitizeHtml('ignored');
    } finally {
      vi.unstubAllGlobals();
    }

    expect(result).toContain('<p>Server rendered message</p>');
  });
});
