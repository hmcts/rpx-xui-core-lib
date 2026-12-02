import { ElementRef, QueryList } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { TabsComponent } from '../../projects/core-lib/case/editor-tabs/lib/tabs/tabs.component';
import { TabComponent } from '../../projects/core-lib/case/editor-tabs/lib/tabs/tab.component';
import { CaseFileViewFolderSelectorComponent } from '../../projects/core-lib/case/file-view-read/lib/case-file-view/components/case-file-view-folder-selector/case-file-view-folder-selector.component';

export const registered = true;

describe('Editor shell and case-file folder selection', () => {
  it('Toolkit tabs selects the route panel and falls back for a missing fragment', () => {
    const overview = { id: 'overview', selected: false } as TabComponent;
    const details = { id: 'details', selected: false } as TabComponent;
    const component = new TabsComponent({ snapshot: { fragment: 'details' } } as ActivatedRoute);
    component.panels = queryList([overview, details]);

    component.ngAfterContentInit();
    expect([overview.selected, details.selected]).toEqual([false, true]);

    component.show('missing');
    expect([overview.selected, details.selected]).toEqual([true, false]);
  });

  it('Toolkit tabs navigates by keyboard and ignores modified, unsupported and out-of-range events', () => {
    const buttons = [document.createElement('button'), document.createElement('button')];
    document.body.append(...buttons);
    const component = new TabsComponent({ snapshot: { fragment: null } } as ActivatedRoute);
    component.panels = queryList([{ id: 'first' }, { id: 'last' }] as TabComponent[]);
    component.tabs = queryList(buttons.map((button) => new ElementRef(button)));
    const event = (key: string, options: KeyboardEventInit = {}) => {
      const value = new KeyboardEvent('keydown', { key, cancelable: true, ...options });
      const preventDefault = vi.spyOn(value, 'preventDefault');
      return { value, preventDefault };
    };

    const right = event('ArrowRight');
    component.onKeydown(right.value, 0);
    expect(right.preventDefault).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(buttons[1]);

    const left = event('ArrowLeft');
    component.onKeydown(left.value, 0);
    expect(document.activeElement).toBe(buttons[1]);

    component.onKeydown(event('Home').value, 1);
    expect(document.activeElement).toBe(buttons[0]);
    component.onKeydown(event('End').value, 0);
    expect(document.activeElement).toBe(buttons[1]);

    const modified = event('ArrowRight', { altKey: true });
    component.onKeydown(modified.value, 0);
    expect(modified.preventDefault).not.toHaveBeenCalled();
    const unsupported = event('Enter');
    component.onKeydown(unsupported.value, 0);
    expect(unsupported.preventDefault).not.toHaveBeenCalled();
    component.onKeydown(event('ArrowRight').value, 2);

    component.tabs = queryList([]);
    component.onKeydown(event('ArrowLeft').value, 0);
    buttons.forEach((button) => button.remove());
  });

  it('case-file folder selector restores the matching nested category path and leaves a missing path unselected', () => {
    const parent = document.createElement('input');
    const child = document.createElement('input');
    parent.id = 'parent';
    child.id = 'child';
    document.body.append(parent, child);
    const documentNode = { document_binary_url: '/doc/1', attribute_path: 'scan' };
    const categories = [{
      category_id: 'parent', documents: [] as unknown[], sub_categories: [{
        category_id: 'child', documents: [documentNode], sub_categories: [] as unknown[]
      }]
    }];
    const dialogRef = { close: vi.fn() };
    const component = new CaseFileViewFolderSelectorComponent(dialogRef as never, {
      categories,
      document: documentNode
    } as never);

    component.ngAfterViewInit();
    expect([parent.checked, child.checked]).toEqual([true, true]);

    const missing = new CaseFileViewFolderSelectorComponent(dialogRef as never, {
      categories,
      document: { document_binary_url: '/doc/missing', attribute_path: 'scan' }
    } as never);
    missing.ngAfterViewInit();
    expect(missing.selected).toBe('');
    parent.remove();
    child.remove();
  });

  it('case-file folder selector clears deeper choices only when checked and returns the selected category', () => {
    const descendant = document.createElement('input');
    const deeper = document.createElement('input');
    descendant.name = 'level-1';
    deeper.name = 'level-2';
    descendant.checked = true;
    deeper.checked = true;
    document.body.append(descendant, deeper);
    const dialogRef = { close: vi.fn() };
    const component = new CaseFileViewFolderSelectorComponent(dialogRef as never, {
      categories: [], document: {}
    } as never);
    const target = document.createElement('input');
    target.id = 'new-category';
    target.name = 'level-0';
    target.checked = true;

    component.handleChange({ target } as unknown as Event);
    expect(component.selected).toBe('new-category');
    expect([descendant.checked, deeper.checked]).toEqual([false, false]);
    component.save();
    expect(dialogRef.close).toHaveBeenCalledWith('new-category');

    target.checked = false;
    descendant.checked = true;
    component.handleChange({ target } as unknown as Event);
    expect(descendant.checked).toBe(true);
    descendant.remove();
    deeper.remove();
  });

  it('case-file folder selector closes without a value when cancelled or saved before selection', () => {
    const dialogRef = { close: vi.fn() };
    const component = new CaseFileViewFolderSelectorComponent(dialogRef as never, {
      categories: [], document: {}
    } as never);

    component.save();
    component.cancel();
    expect(dialogRef.close.mock.calls).toEqual([[null], []]);
  });
});

function queryList<T>(items: T[]): QueryList<T> {
  const result = new QueryList<T>();
  result.reset(items);
  return result;
}
