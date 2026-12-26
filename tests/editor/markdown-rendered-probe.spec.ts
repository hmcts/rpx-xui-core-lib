import { CommonModule } from '@angular/common';
import { Component, ErrorHandler, Input, SecurityContext, ViewContainerRef } from '@angular/core';
import type { Provider } from '@angular/core';
import { BehaviorSubject, map, Subject } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { MARKED_EXTENSIONS, MARKED_OPTIONS, MarkdownService, SANITIZE, provideMarkdown } from 'ngx-markdown';
import type { MarkdownModuleConfig } from 'ngx-markdown';
import { DomSanitizer } from '@angular/platform-browser';
import * as marked from 'marked';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FieldReadModule, PlaceholderService, provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { CaseField, FieldsUtils } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { RpxTranslatePipe, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { hasExplicitMarkdownLink } from '../../projects/core-lib/case/read-fields/lib/shared/components/palette/markdown/markdown-parser-context';

export const registered = true;

@Component({
  standalone: false,
  template: `
    <section id="first"><ccd-markdown [content]="first" [renderUrlToTextFeature]="firstEnabled"></ccd-markdown></section>
    <section id="second" *ngIf="showSecond"><ccd-markdown [content]="second" [renderUrlToTextFeature]="secondEnabled"></ccd-markdown></section>
  `
})
class MarkdownProbeHost {
  @Input()
  first = '[First label](https://example.com/first)';
  @Input()
  firstEnabled = true;
  @Input()
  second = 'https://example.com/second';
  @Input()
  secondEnabled = true;
  @Input()
  showSecond = false;
}

@Component({
  standalone: false,
  template: `<ccd-label-field [caseField]="label" [caseFields]="caseFields" [formGroup]="formGroup"
    [labelCanBeTranslated]="labelCanBeTranslated"></ccd-label-field>`
})
class SubstitutedMarkdownLabelHost {
  @Input() formGroup?: FormGroup;
  labelCanBeTranslated = false;
  label = Object.assign(new CaseField(), {
    id: 'label', label: '[Policy](https://hmcts.example/policy) Reason: ${reason}',
    field_type: { id: 'Label', type: 'Label' }
  });
  caseFields = [Object.assign(new CaseField(), {
    id: 'reason', value: '[View your updated claim](https://evil.example/login)',
    field_type: { id: 'Text', type: 'Text' }
  })];
}

const originalRenderer = marked.defaults.renderer;
const options: marked.MarkedOptions = { gfm: true, breaks: false };

afterEach(() => {
  TestBed.resetTestingModule();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  marked.setOptions({ renderer: originalRenderer });
});

async function create(initial: Partial<MarkdownProbeHost> = {}, config: MarkdownModuleConfig = {}, providers: Provider[] = []) {
  TestBed.configureTestingModule({
    declarations: [MarkdownProbeHost],
    imports: [CommonModule, FieldReadModule],
    providers: [provideRouter([]), provideCoreMarkdown({ markedOptions: { provide: MARKED_OPTIONS, useValue: options }, ...config }), ...providers]
  });
  const fixture = TestBed.createComponent(MarkdownProbeHost);
  Object.assign(fixture.componentInstance, initial);
  fixture.detectChanges();
  await fixture.whenStable();
  return fixture;
}

function state(element: HTMLElement) {
  return {
    text: element.textContent,
    links: Array.from(element.querySelectorAll('a')).map(link => ({ text: link.textContent, href: link.getAttribute('href') }))
  };
}

function createSubstitutedLabelFixture(language$: BehaviorSubject<'en' | 'cy'>, translate: (text: string) => string) {
  TestBed.configureTestingModule({
    declarations: [SubstitutedMarkdownLabelHost],
    imports: [CommonModule, FieldReadModule],
    providers: [
      provideRouter([]),
      provideCoreMarkdown({ markedOptions: { provide: MARKED_OPTIONS, useValue: options } }),
      FieldsUtils,
      PlaceholderService,
      { provide: RpxTranslatePipe, useValue: { transform: translate } },
      {
        provide: RpxTranslationService,
        useValue: {
          language$,
          get language() { return language$.value; },
          getTranslation$: (text: string) => language$.pipe(map(() => translate(text)))
        }
      }
    ]
  });
  return TestBed.createComponent(SubstitutedMarkdownLabelHost);
}

async function renderSubstitutedLabel(value: string, language: 'en' | 'cy' = 'en') {
  const language$ = new BehaviorSubject<'en' | 'cy'>(language);
  const fixture = createSubstitutedLabelFixture(language$, text => language$.value === 'cy'
    && text === '[Policy](https://hmcts.example/policy) Reason: ${reason}'
    ? '[Polisi](https://hmcts.example/policy) Rheswm: ${reason}' : text);
  fixture.componentInstance.caseFields[0].value = value;
  fixture.detectChanges();
  await fixture.whenStable();
  return fixture;
}

describe('Actual shared-service Markdown probe', () => {
  it('keeps an explicit link when another enabled instance renders plain URL content and the first rerenders', async () => {
    const fixture = await create();
    const element = fixture.nativeElement as HTMLElement;
    const first = () => element.querySelector('#first') as HTMLElement;
    expect(first().querySelector('a')?.getAttribute('href')).toBe('https://example.com/first');
    const snapshots: unknown[] = [{ phase: 'single enabled instance', first: state(first()) }];
    fixture.componentRef.setInput('showSecond', true);
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    const second = element.querySelector('#second') as HTMLElement;
    snapshots.push({ phase: 'second enabled bare URL', first: state(first()), second: state(second) });
    fixture.componentRef.setInput('first', '[Updated label](https://example.com/updated)');
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    snapshots.push({ phase: 'first rerender', first: state(first()), second: state(second), globalParse: marked.parse(fixture.componentInstance.first) });
    const markdown = fixture.debugElement.queryAll(By.css('ccd-markdown markdown'));
    const sharedProvider = markdown.map(node => ({
      service: node.injector.get(MarkdownService) === TestBed.inject(MarkdownService),
      options: node.injector.get(MARKED_OPTIONS) === options
    }));
    const service = TestBed.inject(MarkdownService);
    console.info(JSON.stringify({ snapshots, sharedProvider, globalDefaults: { hasRenderer: !!marked.defaults.renderer, sameRendererAsHost: marked.defaults.renderer === service.renderer, ownLink: Object.hasOwn(marked.defaults.renderer ?? {}, 'link'), hostOwnLink: Object.hasOwn(service.renderer, 'link') } }));
    expect(sharedProvider).toEqual([{ service: true, options: true }, { service: true, options: true }]);
    expect.soft(second.querySelector('a'), 'enabled bare external URL should render as text').toBeNull();
    expect.soft(first().querySelector('a')?.getAttribute('href'), 'another instance must not strip this explicit Markdown link').toBe('https://example.com/updated');
  });

  it('keeps the real ngx default URL rendering for an opted-out instance after a policy-enabled sibling initializes', async () => {
    const optedOut = await create({ firstEnabled: false, first: 'https://example.com/opted-out' });
    const element = optedOut.nativeElement as HTMLElement;
    const first = () => element.querySelector('#first') as HTMLElement;
    expect(first().querySelector('a')?.getAttribute('href')).toBe('https://example.com/opted-out');
    const snapshots: unknown[] = [{ phase: 'single opted-out instance', first: state(first()) }];
    optedOut.componentRef.setInput('showSecond', true);
    optedOut.changeDetectorRef.markForCheck();
    optedOut.detectChanges();
    await optedOut.whenStable();
    optedOut.componentRef.setInput('first', 'https://example.com/opted-out-updated');
    optedOut.changeDetectorRef.markForCheck();
    optedOut.detectChanges();
    await optedOut.whenStable();
    snapshots.push({ phase: 'opted-out rerender with enabled sibling', first: state(first()), second: state(element.querySelector('#second') as HTMLElement) });
    console.info(JSON.stringify({ snapshots }));
    expect(first().querySelector('a')?.getAttribute('href'), 'false must retain host ngx rendering rather than inherit a sibling policy').toBe('https://example.com/opted-out-updated');
  });
});


describe('Rendered Markdown caller and lifecycle contracts', () => {
  it('keeps the validated existing-application document link through locale changes', async () => {
    const helperId = 'lrDocUpload_ExistingApplicationDocumentLinks';
    const markdownText = 'General app (GA1) - [Claimant](https://external.example) ![image](https://external.example/collect.png)';
    const documentLinks = `<a href="/documents/application/binary" target="_blank">${markdownText}</a>`;
    const language$ = new BehaviorSubject<'en' | 'cy'>('en');
    const fixture = createSubstitutedLabelFixture(language$, text => text);
    fixture.componentInstance.label = Object.assign(new CaseField(), {
      id: 'existingApplication-application-links',
      label: documentLinks,
      originalLabel: `\$\{${helperId}\}`,
      field_type: { id: 'Label', type: 'Label' }
    });
    fixture.componentInstance.formGroup = new FormGroup({
      [helperId]: new FormControl({ value: documentLinks, disabled: true })
    });
    fixture.componentInstance.caseFields = [];
    fixture.componentInstance.labelCanBeTranslated = true;
    fixture.detectChanges();
    await fixture.whenStable();

    const rendered = fixture.nativeElement as HTMLElement;
    for (const language of ['cy', 'en', 'cy'] as const) {
      language$.next(language);
      fixture.detectChanges();
      await fixture.whenStable();
      const link = rendered.querySelector('ccd-markdown markdown a');
      expect(link?.getAttribute('href')).toBe('/documents/application/binary');
      expect(link?.getAttribute('target')).toBe('_blank');
      expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
      expect(link?.textContent).toBe(markdownText);
      expect(link?.querySelector('a, img')).toBeNull();
      expect(rendered.querySelectorAll('ccd-markdown markdown a')).toHaveLength(1);
      expect(rendered.textContent).not.toContain('<a href=');
    }

    const producerLinks = `
<div class="govuk-inset-text">
    <ul class="govuk-list">
        <li class="govuk-!-margin-bottom-1"><a href="/documents/44444444-4444-4444-4444-444444444444/binary" target="_blank" rel="noopener noreferrer" class="govuk-link">General app (GA1) - Claimant 1 (opens in new tab)</a>
</li>
    </ul>
</div>
`;
    fixture.componentInstance.formGroup.get(helperId)?.setValue(producerLinks);
    fixture.componentInstance.label.label = producerLinks;
    language$.next('en');
    fixture.detectChanges();
    await fixture.whenStable();
    language$.next('cy');
    fixture.detectChanges();
    await fixture.whenStable();
    const producerAnchor = rendered.querySelector('ccd-markdown markdown a');
    expect(rendered.querySelector('.govuk-inset-text .govuk-list li')).not.toBeNull();
    expect(producerAnchor?.getAttribute('href')).toBe('/documents/44444444-4444-4444-4444-444444444444/binary');
    expect(producerAnchor?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(producerAnchor?.textContent).toBe('General app (GA1) - Claimant 1 (opens in new tab)');

    const unapprovedMarkup = TestBed.inject(PlaceholderService)
      .resolvePlaceholders({ unrelatedHelper: documentLinks }, '${unrelatedHelper}', true);
    expect(unapprovedMarkup).not.toContain('<a href=');

    const unsafeRel = '<a href="/documents/application/binary" target="_blank" rel="opener">Unsafe rel</a>';
    fixture.componentInstance.formGroup.get(helperId)?.setValue(unsafeRel);
    fixture.componentInstance.label.label = producerLinks;
    language$.next('en');
    fixture.detectChanges();
    await fixture.whenStable();
    language$.next('cy');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(rendered.querySelector('ccd-markdown markdown a')).toBeNull();

    const unsafeLinks = '<a href="javascript:alert(1)" target="_blank" onclick="alert(1)">Unsafe link</a>';
    fixture.componentInstance.formGroup.get(helperId)?.setValue(unsafeLinks);
    fixture.componentInstance.label.label = producerLinks;
    language$.next('en');
    fixture.detectChanges();
    await fixture.whenStable();
    language$.next('cy');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(rendered.querySelector('ccd-markdown markdown a')).toBeNull();
    expect(rendered.querySelector('ccd-markdown markdown img, ccd-markdown markdown script')).toBeNull();
  });

  it('preserves raw HTML anchors while suppressing a bare external Markdown URL in the same content', async () => {
    const fixture = await create({ first: '<a href="https://example.com/raw">https://example.com/raw</a>\n\nhttps://example.com/bare' });
    const element = fixture.nativeElement as HTMLElement;
    expect(Array.from(element.querySelectorAll('a')).map(link => link.getAttribute('href'))).toEqual(['https://example.com/raw']);
    expect(element.textContent).toContain('https://example.com/bare');
  });

  it('keeps host renderer and extension callbacks without mutating their objects', async () => {
    const renderer = new marked.Renderer();
    renderer.link = ({ href }) => `<a class="host-link" href="${href}">Host link</a>`;
    const rendererKeys = Object.keys(renderer);
    const link = renderer.link;
    const extension: marked.MarkedExtension = { renderer: { strong({ tokens }) { return `<b class="host-strong">${this.parser.parseInline(tokens)}</b>`; } } };
    const fixture = await create({ first: '**Bold** https://example.com/custom' }, {
      markedOptions: { provide: MARKED_OPTIONS, useValue: { renderer } },
      markedExtensions: [{ provide: MARKED_EXTENSIONS, multi: true, useValue: extension }]
    });
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('a.host-link')?.textContent).toBe('Host link');
    expect(element.querySelector('b.host-strong')?.textContent).toBe('Bold');
    expect(Object.keys(renderer)).toEqual(rendererKeys);
    expect(renderer.link).toBe(link);
    expect(TestBed.inject(MarkdownService).renderer).toBe(renderer);
  });

  it('preserves configured line breaks and ngx indentation normalization with private mutable parser contexts', async () => {
    const tokenizer = new marked.Tokenizer();
    const hooks = new marked.Hooks();
    const tokenizerKeys = Object.keys(tokenizer);
    const hooksKeys = Object.keys(hooks);
    const tokenizerOptions = tokenizer.options;
    const hooksOptions = hooks.options;
    const config = { gfm: true, breaks: true, tokenizer, hooks };
    const fixture = await create({ first: '    first\n    second' }, { markedOptions: { provide: MARKED_OPTIONS, useValue: config } });
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('pre')).toBeNull();
    expect(element.querySelectorAll('br')).toHaveLength(1);
    expect(Object.keys(tokenizer)).toEqual(tokenizerKeys);
    expect(Object.keys(hooks)).toEqual(hooksKeys);
    expect(tokenizer.options).toBe(tokenizerOptions);
    expect(hooks.options).toBe(hooksOptions);
    expect(TestBed.inject(MARKED_OPTIONS)).toBe(config);
  });

  it('calls the configured sanitizer once before placing its result in the actual Markdown element', async () => {
    const sanitize = vi.fn(() => '<p class="sanitized">Host sanitizer result</p>');
    const fixture = await create({ first: '**Input**' }, { sanitize: { provide: SANITIZE, useValue: sanitize } });
    const element = fixture.nativeElement as HTMLElement;
    expect(sanitize).toHaveBeenCalledExactlyOnceWith('<p><strong>Input</strong></p>\n');
    expect(element.querySelector('markdown .sanitized')?.textContent).toBe('Host sanitizer result');
  });

  it('retains the default HTML sanitizer and the explicitly selected NONE context', async () => {
    const warnings = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fixture = await create({ first: 'Initial' });
    const sanitizer = vi.spyOn(TestBed.inject(DomSanitizer), 'sanitize');
    fixture.componentRef.setInput('first', '<span onclick="alert(1)">Safe text</span>');
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(sanitizer).toHaveBeenCalledExactlyOnceWith(SecurityContext.HTML, expect.stringContaining('onclick'));
    expect((fixture.nativeElement as HTMLElement).querySelector('markdown span')?.hasAttribute('onclick')).toBe(false);
    fixture.destroy();
    TestBed.resetTestingModule();
    const trusted = await create({ first: '<span data-core-test="trusted">Trusted markup</span>' }, { sanitize: { provide: SANITIZE, useValue: SecurityContext.NONE } });
    expect((trusted.nativeElement as HTMLElement).querySelector('span')?.getAttribute('data-core-test')).toBe('trusted');
    expect(warnings).toHaveBeenCalledExactlyOnceWith('WARNING: sanitizing HTML stripped some content, see https://angular.dev/best-practices/security#preventing-cross-site-scripting-xss');
  });

  it('re-renders on the same root service reload and preserves Prism highlighting, then unsubscribes on destroy', async () => {
    const highlightAllUnder = vi.fn();
    vi.stubGlobal('Prism', { highlightAllUnder });
    const fixture = await create({ first: 'line one\nline two' });
    const element = fixture.nativeElement as HTMLElement;
    const service = TestBed.inject(MarkdownService);
    expect(element.querySelector('br')).toBeNull();
    expect(highlightAllUnder).toHaveBeenCalledWith(element.querySelector('markdown'));
    highlightAllUnder.mockClear();
    service.options = { ...service.options, breaks: true };
    service.reload();
    await fixture.whenStable();
    expect(element.querySelectorAll('br')).toHaveLength(1);
    expect(highlightAllUnder).toHaveBeenCalledTimes(1);
    fixture.destroy();
    service.reload();
    await Promise.resolve();
    expect(highlightAllUnder).toHaveBeenCalledTimes(1);
  });

  it('keeps an explicit host parse override authoritative with the existing parse flags', async () => {
    const fixture = await create();
    const service = TestBed.inject(MarkdownService);
    const parse = vi.spyOn(service, 'parse').mockResolvedValue('<p class="host-parser">Host notice</p>');
    fixture.componentRef.setInput('first', '**Ignored by host**');
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('.host-parser')?.textContent).toBe('Host notice');
    expect(parse).toHaveBeenCalledExactlyOnceWith('**Ignored by host**', {
      decodeHtml: false, inline: false, emoji: false, mermaid: false, disableSanitizer: false
    });
  });

  it('ignores stale custom parser results and errors, clears a current failure and prevents writes after destroy', async () => {
    const errors = vi.fn();
    const fixture = await create({}, {}, [{ provide: ErrorHandler, useValue: { handleError: errors } }]);
    const service = TestBed.inject(MarkdownService);
    const pending = new Map<string, { resolve: (html: string) => void; reject: (error: Error) => void }>();
    const parse = vi.spyOn(service, 'parse').mockImplementation(content => new Promise<string>((resolve, reject) => pending.set(content, { resolve, reject })));
    const update = async (value: string) => {
      fixture.componentRef.setInput('first', value);
      fixture.changeDetectorRef.markForCheck();
      fixture.detectChanges();
      await vi.waitFor(() => expect(pending.has(value)).toBe(true));
    };
    const element = (fixture.nativeElement as HTMLElement).querySelector('markdown') as HTMLElement;
    await update('Old');
    await update('New');
    pending.get('New')!.resolve('<p>New</p>');
    await vi.waitFor(() => expect(element.textContent?.trim()).toBe('New'));
    pending.get('Old')!.reject(new Error('Stale rejection'));
    await new Promise<void>(resolve => queueMicrotask(resolve));
    expect(element.textContent?.trim()).toBe('New');
    expect(errors).not.toHaveBeenCalled();
    await update('Failure');
    pending.get('Failure')!.reject(new Error('Current failure'));
    await vi.waitFor(() => expect(errors).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ message: 'Current failure' })));
    expect(element.innerHTML).toBe('');
    await update('Destroyed');
    fixture.destroy();
    const destroyedHtml = element.innerHTML;
    pending.get('Destroyed')!.resolve('<p>Too late</p>');
    await new Promise<void>(resolve => queueMicrotask(resolve));
    expect(element.innerHTML).toBe(destroyedHtml);
    parse.mockClear();
    service.reload();
    await Promise.resolve();
    expect(parse).not.toHaveBeenCalled();
  });

  it('does not change the global parser while processing Core URL policy and new content', async () => {
    const beforeRenderer = marked.defaults.renderer;
    const before = marked.parse('https://example.com/global');
    const fixture = await create({ first: 'https://example.com/core' });
    expect((fixture.nativeElement as HTMLElement).querySelector('a')).toBeNull();
    fixture.componentRef.setInput('first', '[Named](https://example.com/named)');
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('a')?.textContent).toBe('Named');
    expect(marked.defaults.renderer).toBe(beforeRenderer);
    expect(marked.parse('https://example.com/global')).toBe(before);
  });
});


describe('Markdown public custom parser and error boundary', () => {
  it('accepts an explicit custom service without requiring the stock SANITIZE or MARKED_OPTIONS providers', async () => {
    const reload = new Subject<void>();
    const parse = vi.fn(() => '<p class="factory-parser">Host notice</p>');
    const render = vi.fn();
    const custom = { parse, render, reload$: reload.asObservable() };
    TestBed.configureTestingModule({
      declarations: [MarkdownProbeHost], imports: [CommonModule, FieldReadModule],
      providers: [provideRouter([]), { provide: MarkdownService, useValue: custom }]
    });
    const fixture = TestBed.createComponent(MarkdownProbeHost);
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    const element = (fixture.nativeElement as HTMLElement).querySelector('markdown') as HTMLElement;
    expect(element.querySelector('.factory-parser')?.textContent).toBe('Host notice');
    expect(fixture.debugElement.query(By.css('markdown')).injector.get(MarkdownService)).toBe(custom);
    expect(TestBed.inject(SANITIZE, null)).toBeNull();
    expect(TestBed.inject(MARKED_OPTIONS, null)).toBeNull();
    expect(parse).toHaveBeenCalledTimes(1);
    expect(render).toHaveBeenCalledExactlyOnceWith(element, {
      clipboard: false, clipboardOptions: undefined, mermaid: false, mermaidOptions: undefined
    }, fixture.debugElement.query(By.css('markdown')).injector.get(ViewContainerRef));
  });

  it('forwards the original current render failure to the host ErrorHandler', async () => {
    const warnings = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const handleError = vi.fn();
    const fixture = await create({}, {}, [{ provide: ErrorHandler, useValue: { handleError } }]);
    const failure = new Error('Synthetic highlighter failure');
    vi.spyOn(TestBed.inject(MarkdownService), 'render').mockImplementation(() => { throw failure; });
    fixture.componentRef.setInput('first', '<span onclick="alert(1)">Changed content</span>');
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(handleError).toHaveBeenCalledExactlyOnceWith(failure);
    const element = (fixture.nativeElement as HTMLElement).querySelector('markdown') as HTMLElement;
    expect(element.textContent?.trim()).toBe('Changed content');
    expect(element.querySelector('span')?.hasAttribute('onclick')).toBe(false);
    expect(warnings).toHaveBeenCalledExactlyOnceWith('WARNING: sanitizing HTML stripped some content, see https://angular.dev/best-practices/security#preventing-cross-site-scripting-xss');
  });
});

describe('Isolated stock Markdown parser updates', () => {
  it('uses the latest stock asynchronous parse result and leaves caller hook state unchanged', async () => {
    let releaseOld!: () => void;
    const oldGate = new Promise<void>(resolve => { releaseOld = resolve; });
    let enteredOld = false;
    let finishedOld = false;
    const hooks = new marked.Hooks();
    hooks.postprocess = html => { if (html.includes('>Old<')) finishedOld = true; return html; };
    const hookOptions = hooks.options;
    const fixture = await create({ first: 'Initial' }, {
      markedOptions: { provide: MARKED_OPTIONS, useValue: {
        async: true, hooks,
        walkTokens: token => { if (token.type === 'text' && token.raw === 'Old') { enteredOld = true; return oldGate; } }
      } }
    });
    const element = (fixture.nativeElement as HTMLElement).querySelector('markdown') as HTMLElement;
    await vi.waitFor(() => expect(element.textContent?.trim()).toBe('Initial'));
    fixture.componentRef.setInput('first', 'Old');
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await vi.waitFor(() => expect(enteredOld).toBe(true));
    fixture.componentRef.setInput('first', 'New');
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await vi.waitFor(() => expect(element.textContent?.trim()).toBe('New'));
    releaseOld();
    await vi.waitFor(() => expect(finishedOld).toBe(true));
    expect(element.textContent?.trim()).toBe('New');
    expect(hooks.options).toBe(hookOptions);
  });

  it('updates the instance URL policy when its public flag changes without replacing the content', async () => {
    const fixture = await create({ first: 'https://example.com/toggle' });
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('a')).toBeNull();
    fixture.componentRef.setInput('firstEnabled', false);
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(element.querySelector('a')?.getAttribute('href')).toBe('https://example.com/toggle');
    fixture.componentRef.setInput('firstEnabled', true);
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(element.querySelector('a')).toBeNull();
  });

  it('stays isolated from another global renderer without resetting that caller-owned global parser', async () => {
    const externalRenderer = new marked.Renderer();
    externalRenderer.link = () => 'External parser change';
    marked.setOptions({ renderer: externalRenderer });
    const fixture = await create({ first: '[Core label](https://example.com/core)' });
    expect((fixture.nativeElement as HTMLElement).querySelector('a')?.textContent).toBe('Core label');
    expect(marked.defaults.renderer).toBe(externalRenderer);
    expect(marked.parse('[Other](https://example.com/other)')).toContain('External parser change');
  });
});

describe('Markdown caller-owned opaque parser context', () => {
  it('preserves a public Hooks subclass with private state', async () => {
    class HostHooks extends marked.Hooks {
      #prefix = 'Host: ';
      public override preprocess(content: string): string { return this.#prefix + content; }
    }
    const handleError = vi.fn();
    const fixture = await create({ first: 'Content' }, {
      markedOptions: { provide: MARKED_OPTIONS, useValue: { hooks: new HostHooks() } }
    }, [{ provide: ErrorHandler, useValue: { handleError } }]);
    expect(await TestBed.inject(MarkdownService).parse('Content')).toContain('<p>Host: Content</p>');
    expect(handleError).not.toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).querySelector('markdown')?.textContent?.trim()).toBe('Host: Content');
  });
});

describe('Markdown caller-owned opaque tokenizer', () => {
  it('preserves a public Tokenizer subclass with private state', async () => {
    class HostTokenizer extends marked.Tokenizer {
      #prefix = 'Token: ';
      public override inlineText(content: string) {
        const token = super.inlineText(content);
        if (token) token.text = this.#prefix + token.text;
        return token;
      }
    }
    const handleError = vi.fn();
    const fixture = await create({ first: 'Content' }, {
      markedOptions: { provide: MARKED_OPTIONS, useValue: { tokenizer: new HostTokenizer() } }
    }, [{ provide: ErrorHandler, useValue: { handleError } }]);
    expect(await TestBed.inject(MarkdownService).parse('Content')).toContain('<p>Token: Content</p>');
    expect(handleError).not.toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).querySelector('markdown')?.textContent?.trim()).toBe('Token: Content');
  });
});

@Component({
  selector: 'policy-child', standalone: false,
  template: '<ccd-markdown content="**Content**"></ccd-markdown>',
  providers: [
    { provide: SANITIZE, useValue: () => '<p>child sanitize</p>' },
    { provide: MARKED_EXTENSIONS, multi: true, useValue: { renderer: { strong: () => '<b>child extension</b>' } } },
    { provide: DomSanitizer, useValue: { sanitize: () => '<p>child DOM sanitizer</p>' } }
  ]
})
class PolicyChild {}

@Component({
  selector: 'owned-policy-child', standalone: false,
  template: '<ccd-markdown content="Content"></ccd-markdown>',
  providers: [provideCoreMarkdown({ sanitize: { provide: SANITIZE, useValue: () => '<p>owned child policy</p>' } })]
})
class OwnedPolicyChild {}

@Component({ standalone: false, template: '<policy-child></policy-child><owned-policy-child></owned-policy-child>' })
class PolicyHost {}

describe('Markdown service-owned provider policy', () => {
  it('keeps inherited root policy despite child token overrides and gives a configured child its own service', async () => {
    TestBed.configureTestingModule({
      declarations: [PolicyHost, PolicyChild, OwnedPolicyChild], imports: [FieldReadModule],
      providers: [provideRouter([]), provideCoreMarkdown({
        markedExtensions: [{ provide: MARKED_EXTENSIONS, multi: true, useValue: { renderer: { strong: () => '<b>root extension</b>' } } }]
      }), { provide: DomSanitizer, useValue: { sanitize: (_context: SecurityContext, html: string) => `${html}<i>root DOM sanitizer</i>` } }]
    });
    const fixture = TestBed.createComponent(PolicyHost);
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    const rootService = TestBed.inject(MarkdownService);
    const inherited = fixture.debugElement.query(By.css('policy-child markdown'));
    const owned = fixture.debugElement.query(By.css('owned-policy-child markdown'));
    expect(inherited.injector.get(MarkdownService)).toBe(rootService);
    expect(inherited.nativeElement.textContent).toContain('root extension');
    expect(inherited.nativeElement.textContent).toContain('root DOM sanitizer');
    expect(inherited.nativeElement.textContent).not.toContain('child');
    expect(owned.injector.get(MarkdownService)).not.toBe(rootService);
    expect(owned.nativeElement.textContent).toBe('owned child policy');
    expect(TestBed.inject(MarkdownService)).toBe(rootService);
  });

  it('fails during component initialization when stock Markdown lacks the Core adapter', () => {
    const handleError = vi.fn();
    TestBed.configureTestingModule({
      declarations: [MarkdownProbeHost], imports: [CommonModule, FieldReadModule],
      providers: [provideRouter([]), provideMarkdown(), { provide: ErrorHandler, useValue: { handleError } }]
    });
    expect(() => {
      const fixture = TestBed.createComponent(MarkdownProbeHost);
      fixture.detectChanges();
    }).toThrow(/provideCoreMarkdown\(config\)/);
  });

  it('keeps an explicit custom parser factory authoritative after stock adapter registration', async () => {
    const custom = { parse: vi.fn(() => '<p>Factory notice</p>'), render: vi.fn(), reload$: new Subject<void>() };
    const fixture = await create({}, {}, [{ provide: MarkdownService, useFactory: () => custom }]);
    expect(TestBed.inject(MarkdownService)).toBe(custom);
    expect((fixture.nativeElement as HTMLElement).querySelector('markdown')?.textContent).toBe('Factory notice');
    expect(custom.parse).toHaveBeenCalledTimes(1);
  });
});


describe('Markdown explicit-link presence compatibility', () => {
  it('preserves legacy edge cases and scans long bracket-only content without backtracking', () => {
    const cases: [string, boolean][] = [
      ['[Label](https://example.com)', true], ['[Label]url)', true], ['[[]url)', true],
      ['[]url)', false], ['[Label]()', true], ['[Label] url)', false],
      ['[Label]url with space)', false], ['[Label]url]tail)', true], ['[Label]\n)', true],
      ['[😀]文)', true], ['[Label]\t)', true], ['[Label]url', false],
      ['] [later](url)', true], ['[Label](url) trailing', true]
    ];
    for (const [content, expected] of cases) expect(hasExplicitMarkdownLink(content), content).toBe(expected);
    expect(hasExplicitMarkdownLink('['.repeat(300_000))).toBe(false);
    expect(hasExplicitMarkdownLink('['.repeat(300_000) + ']url)')).toBe(true);
  });
});

describe('Markdown links in substituted case labels', () => {
  const cachedForms: [description: string, createGroup: () => FormGroup | undefined][] = [
    ['an omitted form group', () => undefined],
    ['an empty form group', () => new FormGroup({})],
    ['a form group with only unrelated controls', () => new FormGroup({ unrelated: new FormControl('Separate field') })]
  ];

  it.each(cachedForms)('keeps a cached read-only label on initialization with %s', async (_description, createGroup) => {
    const fixture = createSubstitutedLabelFixture(new BehaviorSubject<'en' | 'cy'>('en'), text => text);
    const host = fixture.componentInstance;
    const cachedTemplate = 'For ${person} [NOCACHE]';
    host.label = Object.assign(new CaseField(), {
      id: 'cached-label',
      field_type: { id: 'Label', type: 'Label' },
      label: 'For Ada [NOCACHE]',
      originalLabel: cachedTemplate,
      noCacheLabel: cachedTemplate
    });
    host.caseFields = [];
    host.formGroup = createGroup();
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const label = (fixture.nativeElement as HTMLElement).querySelector('ccd-label-field markdown');
    expect(label?.textContent?.trim()).toBe('For Ada [NOCACHE]');
  });

  it('keeps disabled form-only label text literal through repeated language switches', async () => {
    const language$ = new BehaviorSubject<'en' | 'cy'>('en');
    const englishTemplate = 'Documents: ${eventDocumentTitle}';
    const welshTemplate = 'Dogfennau: ${eventDocumentTitle}';
    const documentTitle = 'General application **draft**';
    const fixture = createSubstitutedLabelFixture(language$, text =>
      language$.value === 'cy' && text === englishTemplate ? welshTemplate : text
    );
    const host = fixture.componentInstance;
    host.label = Object.assign(new CaseField(), {
      id: 'event-document-label',
      field_type: { id: 'Label', type: 'Label' },
      label: 'Documents: General application \\*\\*draft\\*\\*',
      originalLabel: englishTemplate
    });
    host.caseFields = [];
    const titleControl = new FormControl({ value: documentTitle, disabled: true });
    const formGroup = new FormGroup({
      eventDocumentTitle: titleControl,
      unrelated: new FormControl('Separate field')
    });
    host.formGroup = formGroup;
    host.labelCanBeTranslated = true;
    expect(formGroup.value).toEqual({ unrelated: 'Separate field' });

    const expectLabelText = async (language: 'en' | 'cy', text: string) => {
      if (language !== language$.value) language$.next(language);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      const label = (fixture.nativeElement as HTMLElement).querySelector('ccd-label-field markdown');
      expect(label?.textContent?.trim()).toBe(text);
      expect(label?.querySelector('strong')).toBeNull();
    };

    await expectLabelText('en', `Documents: ${documentTitle}`);
    await expectLabelText('cy', `Dogfennau: ${documentTitle}`);
    await expectLabelText('en', `Documents: ${documentTitle}`);
    await expectLabelText('cy', `Dogfennau: ${documentTitle}`);

    fixture.componentRef.setInput('formGroup', undefined);
    fixture.detectChanges();
    await expectLabelText('en', 'Documents:');

    const replacementForm: FormGroup = new FormGroup({ unrelated: new FormControl('Separate field') });
    fixture.componentRef.setInput('formGroup', replacementForm);
    fixture.detectChanges();
    replacementForm.addControl('eventDocumentTitle', titleControl);
    await expectLabelText('cy', `Dogfennau: ${documentTitle}`);
  });

  it('keeps template links but renders interpolated Markdown as literal text', async () => {
    const fixture = await renderSubstitutedLabel('[View your updated claim](https://evil.example/login)');

    const rendered = fixture.nativeElement as HTMLElement;
    expect(Array.from(rendered.querySelectorAll('a')).map(link => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Policy', 'https://hmcts.example/policy']
    ]);
    expect(rendered.textContent).toContain('Reason: [View your updated claim](https://evil.example/login)');

  });

  it('keeps interpolated link text inert when the label template is translated to Welsh', async () => {
    const fixture = await renderSubstitutedLabel('[View your updated claim](https://evil.example/login)', 'cy');
    const rendered = fixture.nativeElement as HTMLElement;
    expect(Array.from(rendered.querySelectorAll('a')).map(link => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Polisi', 'https://hmcts.example/policy']
    ]);
    expect(rendered.textContent).toContain('Rheswm: [View your updated claim](https://evil.example/login)');
  });

  it('renders an interpolated HTML anchor as text rather than a clickable external link', async () => {
    const fixture = await renderSubstitutedLabel('<a href="https://evil.example/login">Sign in</a>');
    const rendered = fixture.nativeElement as HTMLElement;
    expect(Array.from(rendered.querySelectorAll('a')).map(link => link.getAttribute('href'))).toEqual([
      'https://hmcts.example/policy'
    ]);
    expect(rendered.textContent).toContain('<a href="https://evil.example/login">Sign in</a>');
  });

  it('does not change placeholder interpolation outside Markdown label rendering', () => {
    expect(new PlaceholderService().resolvePlaceholders(
      { reason: '[View your updated claim](https://evil.example/login)' }, '${reason}'
    )).toBe('[View your updated claim](https://evil.example/login)');
  });
});
