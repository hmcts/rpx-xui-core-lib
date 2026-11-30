import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FieldReadModule, MarkdownComponent, provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { afterEach, describe, expect, it } from 'vitest';

export const registered = true;

@Component({ standalone: false, template: '<ccd-markdown [content]="content"></ccd-markdown>' })
class MarkdownHost {
  content = '';
}

afterEach(() => TestBed.resetTestingModule());

async function render(content: string): Promise<HTMLElement> {
  TestBed.configureTestingModule({
    declarations: [MarkdownHost], imports: [FieldReadModule], providers: [provideRouter([]), provideCoreMarkdown()]
  });
  const fixture = TestBed.createComponent(MarkdownHost);
  fixture.componentInstance.content = content;
  fixture.detectChanges();
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

describe('Markdown rendering migration contract', () => {
  it('keeps relative markdown links and their labels', async () => {
    const element = await render('[Case details](/cases/123)');
    expect(element.querySelector('ccd-markdown markdown a')?.getAttribute('href')).toBe('/cases/123');
    expect(element.querySelector('a')?.textContent).toBe('Case details');
    expect(MarkdownComponent.length).toBe(4);
  });

  it('leaves a bare external URL as text', async () => {
    const element = await render('https://example.com/path');
    expect(element.querySelector('ccd-markdown markdown a')).toBeNull();
    expect(element.textContent?.trim()).toBe('https://example.com/path');
  });
});
