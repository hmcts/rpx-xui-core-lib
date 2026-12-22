import { CommonModule } from '@angular/common';
import { OverlayContainer, OverlayModule } from '@angular/cdk/overlay';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AbstractAppConfig } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseFileViewSortColumns } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CaseFileViewFolderSortComponent } from '../../projects/core-lib/case/file-view-read/lib/case-file-view/components/case-file-view-folder/case-file-view-folder-sort/case-file-view-folder-sort.component';
import { CaseFileViewOverlayMenuComponent } from '../../projects/core-lib/case/file-view-read/lib/case-file-view/components/shared/case-file-view-overlay-menu/case-file-view-overlay-menu.component';

export const registered = true;

describe('Case-file folder sort rendered menu', () => {
  let fixture: ComponentFixture<CaseFileViewFolderSortComponent>;
  let overlayContainer: OverlayContainer;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [CaseFileViewFolderSortComponent, CaseFileViewOverlayMenuComponent],
      imports: [CommonModule, OverlayModule],
      providers: [{ provide: AbstractAppConfig, useValue: {} }]
    }).compileComponents();

    fixture = TestBed.createComponent(CaseFileViewFolderSortComponent);
    overlayContainer = TestBed.inject(OverlayContainer);
    fixture.componentInstance.isOpen = true;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => {
    fixture.destroy();
    overlayContainer.ngOnDestroy();
  });

  it.each([
    ['A to Z ascending', 'ascending', CaseFileViewSortColumns.DOCUMENT_NAME],
    ['Z to A descending', 'descending', CaseFileViewSortColumns.DOCUMENT_NAME]
  ] as const)('clicking the rendered %s button emits only %s for the document name column', async (label, direction, column) => {
    const ascending = vi.fn();
    const descending = vi.fn();
    fixture.componentInstance.sortAscending.subscribe(ascending);
    fixture.componentInstance.sortDescending.subscribe(descending);

    const buttons = Array.from(overlayContainer.getContainerElement().querySelectorAll<HTMLButtonElement>('.overlay-menu__item'));
    expect(buttons.map(button => button.textContent?.trim())).toEqual([
      'A to Z ascending', 'Z to A descending', 'Recent first', 'Oldest first'
    ]);
    const button = buttons.find(item => item.textContent?.trim() === label);
    expect(button).toBeDefined();
    button!.click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(direction === 'ascending' ? ascending : descending).toHaveBeenCalledExactlyOnceWith(column);
    expect(direction === 'ascending' ? descending : ascending).not.toHaveBeenCalled();
  });
});
