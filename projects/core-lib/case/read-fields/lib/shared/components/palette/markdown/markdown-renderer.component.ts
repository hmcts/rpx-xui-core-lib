import { AfterViewInit, Component, ElementRef, ErrorHandler, Input, OnChanges, OnDestroy, Renderer2, SecurityContext, ViewContainerRef } from '@angular/core';
import { Hooks, Marked, Renderer, Tokenizer } from 'marked';
import type { MarkedOptions, Tokens } from 'marked';
import { MarkdownService } from 'ngx-markdown';
import { markdownPolicy } from './provide-core-markdown';
import { Subscription } from 'rxjs';

@Component({ selector: 'markdown', template: '', standalone: false })
export class MarkdownRendererComponent implements OnChanges, AfterViewInit, OnDestroy {
  @Input() public data: string;
  @Input() public renderUrlToTextFeature?: boolean;
  private reload?: Subscription;
  private revision = 0;
  private destroyed = false;

  constructor(
    public readonly markdownService: MarkdownService,
    private readonly element: ElementRef<HTMLElement>,
    private readonly renderer: Renderer2,
    private readonly errorHandler: ErrorHandler,
    private readonly viewContainerRef: ViewContainerRef
  ) {}

  public ngOnChanges(): void { void this.render(); }
  public ngAfterViewInit(): void { this.reload = this.markdownService.reload$.subscribe(() => { void this.render(); }); }
  public ngOnDestroy(): void {
    this.destroyed = true;
    this.revision++;
    this.reload?.unsubscribe();
  }

  private async render(): Promise<void> {
    if (this.destroyed) return;
    const revision = ++this.revision;
    let committed = false;
    try {
      // An explicit host parser remains authoritative, including sanitization and link policy.
      const html = await (this.markdownService.parse !== MarkdownService.prototype.parse
        ? this.markdownService.parse(this.data ?? '', { decodeHtml: false, inline: false, emoji: false, mermaid: false, disableSanitizer: false })
        : this.parseStock(this.data ?? ''));
      if (this.destroyed || revision !== this.revision) return;
      this.renderer.setProperty(this.element.nativeElement, 'innerHTML', html);
      committed = true;
      this.markdownService.render(this.element.nativeElement, {
        clipboard: false, clipboardOptions: undefined, katex: false, katexOptions: undefined, mermaid: false, mermaidOptions: undefined
      }, this.viewContainerRef);
    } catch (error) {
      if (this.destroyed || revision !== this.revision) return;
      if (!committed) this.renderer.setProperty(this.element.nativeElement, 'innerHTML', '');
      this.errorHandler.handleError(error);
    }
  }

  private parseStock(content: string): string | Promise<string> {
    const policy = markdownPolicy(this.markdownService);
    const parser = new Marked();
    if (this.renderUrlToTextFeature) parser.use({ renderer: { link: token => this.link(token, content) } });
    if (policy.extensions?.length) parser.use(...policy.extensions);
    const { renderer, tokenizer, hooks, ...options } = this.markdownService.options;
    if (renderer) {
      // ngx-markdown forwards caller-owned renderer methods, not its private marker fields.
      const callbacks = Object.fromEntries(Object.entries(renderer).filter(([key, value]) =>
        typeof value === 'function' && key !== 'constructor' && typeof Reflect.get(Renderer.prototype, key) === 'function'));
      parser.use({ renderer: callbacks });
    }
    const parseOptions: MarkedOptions = { ...options };
    // Opaque caller subclasses retain their own state; private brands cannot be copied.
    if (tokenizer) {
      const prototype = Object.getPrototypeOf(tokenizer);
      parseOptions.tokenizer = prototype === Tokenizer.prototype ? Object.assign(new Tokenizer(), tokenizer)
        : prototype === Object.prototype || prototype === null ? Object.assign(Object.create(prototype), tokenizer) : tokenizer;
    }
    if (hooks) {
      const prototype = Object.getPrototypeOf(hooks);
      parseOptions.hooks = prototype === Hooks.prototype ? Object.assign(new Hooks(), hooks)
        : prototype === Object.prototype || prototype === null ? Object.assign(Object.create(prototype), hooks) : hooks;
    }
    const parsed = parser.parse(this.trimIndentation(content), parseOptions);
    return typeof parsed === 'string' ? this.sanitizeHtml(parsed) : parsed.then(html => this.sanitizeHtml(html));
  }

  private sanitizeHtml(html: string): string {
    const { sanitize, sanitizer } = markdownPolicy(this.markdownService);
    if (typeof sanitize === 'function') return sanitize(html);
    return sanitize === SecurityContext.NONE ? html : sanitizer.sanitize(sanitize, html) ?? '';
  }

  private link({ href, tokens }: Tokens.Link, content: string): string {
    const url = href || '';
    const text = tokens?.map(token => token.raw).join('') || url;
    if (!text || text === url) {
      const origin = new URL(url, window.location.href).origin;
      return origin === window.location.origin || url.startsWith('/') ? `<a href="${url}">${url}</a>` : url;
    }
    return /\[([^\]]+)\]\(?([^ )]+)\)/g.test(content) ? `<a href="${url}">${text}</a>` : text;
  }

  private trimIndentation(content: string): string {
    let indent = Number.NaN;
    return content.split('\n').map(line => {
      let start = indent;
      if (line.length > 0) start = Number.isNaN(start) ? line.search(/\S|$/) : Math.min(line.search(/\S|$/), start);
      if (Number.isNaN(indent)) indent = start;
      return start ? line.substring(start) : line;
    }).join('\n');
  }
}
