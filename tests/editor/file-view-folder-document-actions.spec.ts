import { describe, expect, it, vi } from 'vitest';
import { CaseFileViewFolderDocumentActionsComponent } from '@hmcts/rpx-xui-core-lib/case/file-view-read';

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
});
