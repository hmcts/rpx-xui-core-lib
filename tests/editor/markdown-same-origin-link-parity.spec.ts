import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FieldReadModule, provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { afterEach, describe, expect, it } from 'vitest';

export const registered = true;

@Component({ standalone: false, template: '<ccd-markdown [content]="content"></ccd-markdown>' })
class SameOriginMarkdownHost {
  content = '';
}

let fixture: ComponentFixture<SameOriginMarkdownHost> | undefined;

afterEach(() => {
  fixture?.destroy();
  fixture = undefined;
  TestBed.resetTestingModule();
});

describe('Markdown same-origin absolute link parity', () => {
  it('keeps an absolute same-origin URL as a link when its Markdown label matches the href', async () => {
    const sameOriginUrl = `${window.location.origin}/test-path`;
    TestBed.configureTestingModule({
      declarations: [SameOriginMarkdownHost],
      imports: [FieldReadModule],
      providers: [provideRouter([]), provideCoreMarkdown()]
    });

    fixture = TestBed.createComponent(SameOriginMarkdownHost);
    fixture.componentInstance.content = `[${sameOriginUrl}](${sameOriginUrl})`;
    fixture.detectChanges();
    await fixture.whenStable();

    const link = (fixture.nativeElement as HTMLElement).querySelector('ccd-markdown markdown a');
    expect(link?.getAttribute('href')).toBe(sameOriginUrl);
    expect(link?.textContent).toBe(sameOriginUrl);
  });
});
