import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FieldReadModule, provideCoreMarkdown } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { afterEach, describe, expect, it } from 'vitest';

export const registered = true;

@Component({ standalone: false, template: '<ccd-markdown [content]="content" [renderUrlToTextFeature]="true"></ccd-markdown>' })
class InvalidUrlMarkdownHost {
  content = 'Contact us at http://exa%mple.com or read the guidance below.';
}

let fixture: ComponentFixture<InvalidUrlMarkdownHost> | undefined;

afterEach(() => {
  fixture?.destroy();
  fixture?.nativeElement.remove();
  fixture = undefined;
  TestBed.resetTestingModule();
});

describe('Markdown invalid URL fallback', () => {
  it('keeps surrounding label text when a bare URL has an invalid host', async () => {
    await TestBed.configureTestingModule({
      imports: [FieldReadModule],
      declarations: [InvalidUrlMarkdownHost],
      providers: [provideRouter([]), provideCoreMarkdown()]
    }).compileComponents();
    fixture = TestBed.createComponent(InvalidUrlMarkdownHost);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    await fixture.whenStable();

    const rendered = fixture.nativeElement.textContent as string;
    expect(rendered).toContain('Contact us at');
    expect(rendered).toContain('http://exa%mple.com');
    expect(rendered).toContain('read the guidance below.');
  });
});
