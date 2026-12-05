import { CommonModule } from '@angular/common';
import { OverlayModule } from '@angular/cdk/overlay';
import { TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { describe, expect, it, vi } from 'vitest';
import {
  CaseFileViewFolderDocumentActionsComponent,
  CaseFileViewOverlayMenuComponent
} from '@hmcts/rpx-xui-core-lib/case/file-view-read';

describe('Case file document actions', () => {
  it('adds Change folder only when moving is permitted', () => {
    const permitted = new CaseFileViewFolderDocumentActionsComponent();
    permitted.allowMoving = true;
    permitted.ngOnInit();
    expect(permitted.overlayMenuItems.map(item => item.actionText)).toEqual([
      'Change folder', 'Open in a new tab', 'Download', 'Print'
    ]);

    const readOnly = new CaseFileViewFolderDocumentActionsComponent();
    readOnly.allowMoving = false;
    readOnly.ngOnInit();
    expect(readOnly.overlayMenuItems.map(item => item.actionText)).toEqual([
      'Open in a new tab', 'Download', 'Print'
    ]);
  });

  it('emits the corresponding output for each available menu action', () => {
    const component = new CaseFileViewFolderDocumentActionsComponent();
    component.allowMoving = true;
    component.ngOnInit();
    const outputs = [
      vi.spyOn(component.changeFolderAction, 'emit'),
      vi.spyOn(component.openInANewTabAction, 'emit'),
      vi.spyOn(component.downloadAction, 'emit'),
      vi.spyOn(component.printAction, 'emit')
    ];

    component.overlayMenuItems.forEach(item => item.actionFn());

    outputs.forEach(output => expect(output).toHaveBeenCalledOnce());
  });

  it('renders a document-specific menu name and menuitem roles from the real template', async () => {
    await TestBed.configureTestingModule({
      imports: [CommonModule, OverlayModule, NoopAnimationsModule],
      declarations: [CaseFileViewFolderDocumentActionsComponent, CaseFileViewOverlayMenuComponent]
    }).compileComponents();

    const fixture = TestBed.createComponent(CaseFileViewFolderDocumentActionsComponent);
    fixture.componentRef.setInput('documentName', 'Statement.pdf');
    fixture.detectChanges();
    const trigger = fixture.nativeElement.querySelector('.overlay-toggle') as HTMLButtonElement;

    expect(trigger.getAttribute('aria-label')).toBe('More options for Statement.pdf');
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu');

    trigger.click();
    fixture.detectChanges();
    await vi.waitFor(() => expect(document.querySelector('[role="menu"]')).not.toBeNull());

    const items = Array.from(document.querySelectorAll('[role="menuitem"]'));
    expect(items.map(item => item.textContent?.trim())).toEqual(['Open in a new tab', 'Download', 'Print']);

    fixture.destroy();
    TestBed.resetTestingModule();
  });
});
