import { inject, InjectionToken, SecurityContext } from '@angular/core';
import type { Provider } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import type { MarkedExtension } from 'marked';
import { MARKED_EXTENSIONS, MarkdownService, SANITIZE, provideMarkdown } from 'ngx-markdown';
import type { MarkdownModuleConfig, SanitizeFunction } from 'ngx-markdown';

interface MarkdownPolicy {
  sanitize: SecurityContext | SanitizeFunction;
  extensions: MarkedExtension[] | null;
  sanitizer: DomSanitizer;
}

const stockInstance = new InjectionToken<MarkdownService>('Core Markdown stock instance');
const policies = new WeakMap<MarkdownService, MarkdownPolicy>();

/** Configure the shared SDK service and capture its policy at the same injector. */
export function provideCoreMarkdown(config?: MarkdownModuleConfig): Provider[] {
  return [
    ...provideMarkdown(config),
    ...(!config?.sanitize ? [{ provide: SANITIZE, useValue: SecurityContext.HTML }] : []),
    { provide: stockInstance, useClass: MarkdownService },
    {
      provide: MarkdownService,
      useFactory: () => {
        const service = inject(stockInstance);
        policies.set(service, {
          sanitize: inject(SANITIZE),
          extensions: inject(MARKED_EXTENSIONS, { optional: true }) as MarkedExtension[] | null,
          sanitizer: inject(DomSanitizer)
        });
        return service;
      }
    }
  ];
}

export function markdownPolicy(service: MarkdownService): MarkdownPolicy {
  const policy = policies.get(service);
  if (!policy) throw new Error('Core Markdown requires provideCoreMarkdown(config) at the injector that provides MarkdownService. Replace the stock provideMarkdown() or MarkdownModule.forRoot() registration.');
  return policy;
}
