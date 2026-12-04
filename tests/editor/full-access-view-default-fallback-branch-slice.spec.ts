import { CaseFullAccessViewComponent } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { CaseTab, CaseView } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { EMPTY } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

export const registered = true;

function makeTab(id: string, label: string): CaseTab {
  return Object.assign(new CaseTab(), { id, label, fields: [] });
}

describe('Full-access viewer default tab fallback', () => {
  it('opens the first active tab when the case type has no preferred tab', async () => {
    const overview = makeTab('overview', 'Overview');
    const history = makeTab('history', 'History');
    const tabs = [overview, history];
    const caseDetails = Object.assign(new CaseView(), {
      case_id: '1234567890123456',
      case_type: { id: 'CASE_TYPE_WITHOUT_A_PREFERENCE', jurisdiction: { id: 'TEST' } },
      tabs
    });
    const navigate = vi.fn().mockResolvedValue(true);
    const renderedTabs = tabs.map(({ label }) => ({ textLabel: label }));
    const view = Object.assign(Object.create(CaseFullAccessViewComponent.prototype), {
      caseDetails,
      prependedTabs: [],
      appendedTabs: [],
      location: { path: () => '/cases/case-details/TEST/CASE_TYPE_WITHOUT_A_PREFERENCE/1234567890123456' },
      router: { navigate },
      orderService: { sort: <T>(items: T[]): T[] => items },
      zone: { onStable: EMPTY },
      tabGroup: {
        _tabs: { toArray: () => renderedTabs },
        selectedIndex: 0,
        realignInkBar: vi.fn()
      },
      sortedTabs: tabs,
      selectedTabIndex: 0
    }) as CaseFullAccessViewComponent;

    view.organiseTabPosition();
    await Promise.resolve();

    expect(navigate).toHaveBeenCalledExactlyOnceWith(
      ['cases', 'case-details', 'TEST', 'CASE_TYPE_WITHOUT_A_PREFERENCE', '1234567890123456'],
      { fragment: 'Overview' }
    );
    expect(view.selectedTabIndex).toBe(0);
    expect(view.tabGroup.selectedIndex).toBe(0);
  });

  it('does not navigate when no active or rendered tab remains', () => {
    const caseDetails = Object.assign(new CaseView(), {
      case_id: '1234567890123456',
      case_type: { id: 'CASE_TYPE_WITHOUT_TABS', jurisdiction: { id: 'TEST' } },
      tabs: []
    });
    const navigate = vi.fn();
    const view = Object.assign(Object.create(CaseFullAccessViewComponent.prototype), {
      caseDetails, prependedTabs: [], appendedTabs: [], sortedTabs: [],
      location: { path: () => '/cases/case-details/TEST/CASE_TYPE_WITHOUT_TABS/1234567890123456' },
      router: { navigate }, orderService: { sort: <T>(items: T[]): T[] => items },
      zone: { onStable: EMPTY },
      tabGroup: { _tabs: { toArray: (): never[] => [] }, realignInkBar: vi.fn() }
    }) as CaseFullAccessViewComponent;

    expect(() => view.organiseTabPosition()).not.toThrow();
    expect(navigate).not.toHaveBeenCalled();
  });
});
