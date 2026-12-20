import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FieldReadModule, provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { afterEach, describe, expect, it } from 'vitest';

export const registered = true;

@Component({ standalone: false, template: '<ccd-markdown [content]="content"></ccd-markdown>' })
class MarkdownLinkHost {
  content = '';
}

let fixture: ComponentFixture<MarkdownLinkHost> | undefined;

afterEach(() => {
  fixture?.destroy();
  fixture = undefined;
  TestBed.resetTestingModule();
});

async function renderMarkdown(content: string): Promise<HTMLElement> {
  TestBed.configureTestingModule({
    declarations: [MarkdownLinkHost],
    imports: [FieldReadModule],
    providers: [provideRouter([]), provideCoreMarkdown()]
  });

  fixture = TestBed.createComponent(MarkdownLinkHost);
  fixture.componentInstance.content = content;
  fixture.detectChanges();
  await fixture.whenStable();

  return fixture.nativeElement as HTMLElement;
}

describe('Markdown same-origin absolute link parity', () => {
  it('keeps an absolute same-origin URL as a link when its Markdown label matches the href', async () => {
    const sameOriginUrl = `${window.location.origin}/test-path`;
    const host = await renderMarkdown(`[${sameOriginUrl}](${sameOriginUrl})`);

    const link = host.querySelector('ccd-markdown markdown a');
    expect(link?.getAttribute('href')).toBe(sameOriginUrl);
    expect(link?.textContent).toBe(sameOriginUrl);
  });
});

describe('Markdown blocked-origin absolute link parity', () => {
  it('renders a blocked-origin absolute URL as text when its Markdown label matches the href', async () => {
    const blockedUrl = 'https://blocked.example.com';
    const host = await renderMarkdown(`[${blockedUrl}](${blockedUrl})`);

    expect(host.querySelector('ccd-markdown markdown p')?.textContent).toBe(blockedUrl);
    expect(host.querySelector('ccd-markdown markdown a')).toBeNull();
  });
});

describe('Markdown named external link parity', () => {
  it('renders an anchor when Markdown link syntax is detected', async () => {
    const host = await renderMarkdown('[Docs](https://example.com)');

    const link = host.querySelector('ccd-markdown markdown a');
    expect(link?.getAttribute('href')).toBe('https://example.com');
    expect(link?.textContent).toBe('Docs');
  });
});
