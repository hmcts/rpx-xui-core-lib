import { AbstractAppConfig } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseFileViewSortColumns } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { describe, expect, it, vi } from 'vitest';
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
