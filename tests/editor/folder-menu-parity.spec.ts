import { AbstractAppConfig } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CommonModule } from '@angular/common';
import { OverlayContainer, OverlayModule } from '@angular/cdk/overlay';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CaseFileViewOverlayMenuComponent } from '@hmcts/rpx-xui-core-lib/case/file-view-read';
import { CaseFileViewSortColumns } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CaseFileViewFolderSortComponent } from '../../projects/core-lib/case/file-view-read/lib/case-file-view/components/case-file-view-folder/case-file-view-folder-sort/case-file-view-folder-sort.component';
import { CaseFileViewFolderToggleComponent } from '../../projects/core-lib/case/file-view-read/lib/case-file-view/components/case-file-view-folder/case-file-view-folder-toggle/case-file-view-folder-toggle.component';

export const registered = true;

describe('Case-file folder menu migration contracts', () => {
  it.each([
    ['A to Z ascending', 'ascending', CaseFileViewSortColumns.DOCUMENT_NAME],
    ['Z to A descending', 'descending', CaseFileViewSortColumns.DOCUMENT_NAME],
    ['Recent first', 'descending', CaseFileViewSortColumns.DOCUMENT_UPLOAD_TIMESTAMP],
    ['Oldest first', 'ascending', CaseFileViewSortColumns.DOCUMENT_UPLOAD_TIMESTAMP]
  ] as const)('emits the exact sort column and direction for %s', (label, direction, column) => {
    const component = new CaseFileViewFolderSortComponent({} as AbstractAppConfig);
    component.ngOnInit();
    const ascending = vi.fn(), descending = vi.fn();
    const subscriptions = [component.sortAscending.subscribe(ascending), component.sortDescending.subscribe(descending)];
    try {
      component.overlayMenuItems.find(item => item.actionText === label)!.actionFn();
      expect(direction === 'ascending' ? ascending : descending).toHaveBeenCalledExactlyOnceWith(column);
      expect(direction === 'ascending' ? descending : ascending).not.toHaveBeenCalled();
    } finally { subscriptions.forEach(subscription => subscription.unsubscribe()); }
  });

  it.each(['Expand All', 'Collapse All'])('emits only the selected %s action', label => {
    const component = new CaseFileViewFolderToggleComponent({} as AbstractAppConfig);
    const expand = vi.fn(), collapse = vi.fn();
    const subscriptions = [component.expandAll.subscribe(expand), component.collapseAll.subscribe(collapse)];
    try {
      component.overlayMenuItems.find(item => item.actionText === label)!.actionFn();
      expect(label === 'Expand All' ? expand : collapse).toHaveBeenCalledExactlyOnceWith(true);
      expect(label === 'Expand All' ? collapse : expand).not.toHaveBeenCalled();
    } finally { subscriptions.forEach(subscription => subscription.unsubscribe()); }
  });
});

describe('Case-file overlay menu migration contracts', () => {
  let fixture: ComponentFixture<CaseFileViewOverlayMenuComponent>;
  let component: CaseFileViewOverlayMenuComponent;
  let overlayContainer: OverlayContainer;
  let firstActionCalls: number;
  let secondActionCalls: number;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CommonModule, OverlayModule],
      declarations: [CaseFileViewOverlayMenuComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(CaseFileViewOverlayMenuComponent);
    component = fixture.componentInstance;
    overlayContainer = TestBed.inject(OverlayContainer);
    firstActionCalls = 0;
    secondActionCalls = 0;
    component.title = 'Title test';
    component.menuItems = [
      { actionText: 'Alpha', iconSrc: '/assets/img/alpha.png', actionFn: () => { firstActionCalls += 1; } },
      { actionText: 'Beta', iconSrc: '/assets/img/beta.png', actionFn: () => { secondActionCalls += 1; } }
    ];
    component.isOpen = true;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => {
    fixture.destroy();
    overlayContainer.ngOnDestroy();
  });

  it('creates the overlay menu component', () => {
    expect(component).toBeTruthy();
  });

  it('renders the configured title', () => {
    const menu = overlayContainer.getContainerElement();
    expect(menu.querySelector('.overlay-menu__title')?.textContent?.trim()).toBe('Title test');
  });

  it('renders every menu action with icon and text', () => {
    const buttons = overlayContainer.getContainerElement().querySelectorAll<HTMLButtonElement>('[role="menuitem"]');
    expect(buttons).toHaveLength(component.menuItems.length);

    buttons.forEach((button, index) => {
      const item = component.menuItems[index];
      const icon = button.querySelector('img');
      expect(button.textContent?.trim()).toBe(item.actionText);
      expect(icon?.getAttribute('src')).toBe(item.iconSrc);
      expect(icon?.getAttribute('alt')).toBe(`${item.actionText} icon`);
      expect(icon?.getAttribute('aria-hidden')).toBe('true');
    });
  });

  it('runs the selected action, closes and emits false', async () => {
    const closed = vi.fn();
    component.isOpenChange.subscribe(closed);
    overlayContainer.getContainerElement().querySelector<HTMLButtonElement>('[role="menuitem"]')!.click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(firstActionCalls).toBe(1);
    expect(secondActionCalls).toBe(0);
    expect(component.isOpen).toBe(false);
    expect(closed).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('closeOverlay closes and emits false', () => {
    const closed = vi.fn();
    component.isOpenChange.subscribe(closed);
    component.closeOverlay();

    expect(component.isOpen).toBe(false);
    expect(closed).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('opens from the closed state when the trigger is activated', async () => {
    const opened = vi.fn();
    component.isOpenChange.subscribe(opened);
    fixture.componentRef.setInput('isOpen', false);
    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.overlay-toggle')!.click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.isOpen).toBe(true);
    expect((fixture.nativeElement as HTMLElement).querySelector('.overlay-toggle')?.getAttribute('aria-expanded')).toBe('true');
    expect(opened).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('closes from the open state when the trigger is activated', async () => {
    const closed = vi.fn();
    component.isOpenChange.subscribe(closed);
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.overlay-toggle')!.click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.isOpen).toBe(false);
    expect((fixture.nativeElement as HTMLElement).querySelector('.overlay-toggle')?.getAttribute('aria-expanded')).toBe('false');
    expect(closed).toHaveBeenCalledExactlyOnceWith(false);
  });
});
