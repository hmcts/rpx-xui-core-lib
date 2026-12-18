import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SafeHtmlModule } from '@hmcts/rpx-xui-core-lib/ui/safe-html';
import { afterEach, describe, expect, it } from 'vitest';

@Component({
  standalone: false,
  template: '<div [xuilibSafeHtml]="content"></div>'
})
class SafeHtmlHostComponent {
  public content: string | null | undefined = '';
}

describe('CommonLib SafeHtmlDirective public parity', () => {
  let fixture: ComponentFixture<SafeHtmlHostComponent> | undefined;

  afterEach(() => {
    fixture?.destroy();
    fixture = undefined;
    TestBed.resetTestingModule();
  });

  async function render(content: string): Promise<HTMLDivElement> {
    await TestBed.configureTestingModule({
      declarations: [SafeHtmlHostComponent],
      imports: [SafeHtmlModule]
    }).compileComponents();
    fixture = TestBed.createComponent(SafeHtmlHostComponent);
    fixture.componentInstance.content = content;
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('div') as HTMLDivElement;
  }

  it('renders the pinned CommonLib allowed privacy link', async () => {
    const container = await render('<p>Read the <a href="/privacy-policy">privacy policy</a></p>');

    expect(container.querySelector('a[href="/privacy-policy"]')?.textContent).toBe('privacy policy');
    expect(container.textContent).toBe('Read the privacy policy');
  });

  it('removes unsafe HTML while keeping safe sibling text and attributes', async () => {
    const container = await render(
      '<img src=x onerror=alert(1)><p class="notice" id="removed" style="color:red">Safe</p>' +
      '<script>alert(1)</script><a href="javascript:alert(2)" onclick="alert(3)">Unsafe link</a>' +
      '<a href="data:text/html,unsafe">Data link</a>'
    );

    expect(container.querySelector('img, script, [onerror], [onclick], [style], [id]')).toBeNull();
    expect(container.querySelector('p')?.getAttribute('class')).toBe('notice');
    expect(container.querySelector('p')?.textContent).toBe('Safe');
    expect(container.querySelector('a[href]')).toBeNull();
    expect(container.textContent).toContain('Unsafe link');
    expect(container.textContent).toContain('Data link');
  });

  it('retains the complete 18-tag allowlist and protects links opened in a new tab', async () => {
    const container = await render(
      '<a href="/details" aria-label="Details" class="link" rel="help" target="_blank" title="Read more">a</a>' +
      '<b>b</b><br><div>d</div><em>e</em><h1>1</h1><h2>2</h2><h3>3</h3>' +
      '<h4>4</h4><h5>5</h5><h6>6</h6><li>i</li><ol>o</ol><p>p</p>' +
      '<span>s</span><strong>strong</strong><u>u</u><ul>list</ul>'
    );

    expect(Array.from(container.querySelectorAll('*'), element => element.tagName.toLowerCase())).toEqual([
      'a', 'b', 'br', 'div', 'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'li', 'ol', 'p', 'span', 'strong', 'u', 'ul'
    ]);
    const link = container.querySelector('a') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/details');
    expect(link.getAttribute('aria-label')).toBe('Details');
    expect(link.getAttribute('class')).toBe('link');
    expect(link.getAttribute('title')).toBe('Read more');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('replaces prior nodes and clears the view for null and empty updates', async () => {
    const container = await render('<p>First</p>');
    const first = container.querySelector('p');
    expect(first?.textContent).toBe('First');

    fixture!.componentInstance.content = '<strong>Second</strong>';
    fixture!.changeDetectorRef.markForCheck();
    fixture!.detectChanges();
    expect(container.querySelector('p')).toBeNull();
    expect(container.querySelector('strong')?.textContent).toBe('Second');
    expect(first?.isConnected).toBe(false);

    fixture!.componentInstance.content = null;
    fixture!.changeDetectorRef.markForCheck();
    fixture!.detectChanges();
    expect(container.childNodes).toHaveLength(0);

    fixture!.componentInstance.content = '<em>Restored</em>';
    fixture!.changeDetectorRef.markForCheck();
    fixture!.detectChanges();
    expect(container.querySelector('em')?.textContent).toBe('Restored');
    fixture!.componentInstance.content = '';
    fixture!.changeDetectorRef.markForCheck();
    fixture!.detectChanges();
    expect(container.childNodes).toHaveLength(0);
  });
});
