import { CaseFullAccessViewComponent } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { CaseTab, CaseView } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { EMPTY } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

function caseTab(id: string, label: string, defaultFocus = false): CaseTab {
  return Object.assign(new CaseTab(), { id, label, defaultFocus, fields: [] });
}

function makeView(options: {
  path: string;
  caseTypeId?: string;
  tabs?: CaseTab[];
  renderedLabels?: string[];
  prependedTabs?: CaseTab[];
  appendedTabs?: CaseTab[];
}) {
  const tabs = options.tabs ?? [];
  const caseDetails = Object.assign(new CaseView(), {
    case_id: '1234567890123456',
    case_type: { id: options.caseTypeId ?? 'Synthetic', jurisdiction: { id: 'TEST' } },
    tabs
  });
  const navigate = vi.fn().mockResolvedValue(true);
  const renderedTabs = (options.renderedLabels ?? tabs.map((tab) => tab.label)).map((textLabel) => ({ textLabel }));
  const view = Object.assign(Object.create(CaseFullAccessViewComponent.prototype), {
    caseDetails,
    prependedTabs: options.prependedTabs ?? [],
    appendedTabs: options.appendedTabs ?? [],
    location: { path: () => options.path },
    router: { navigate },
    orderService: { sort: <T>(items: T[]): T[] => items },
    zone: { onStable: EMPTY },
    tabGroup: {
      _tabs: { toArray: () => renderedTabs, find: (predicate: (tab: { textLabel: string }) => boolean) => renderedTabs.find(predicate) },
      selectedIndex: 0,
      realignInkBar: vi.fn()
    },
    sortedTabs: tabs,
    selectedTabIndex: 0
  }) as CaseFullAccessViewComponent;

  return { view, navigate };
}

describe('Full-access viewer tab navigation branches', () => {
  it('deep-links to a supplied appended tab and selects its rendered label', async () => {
    const additionalTab = caseTab('extra-details', 'Additional details');
    const overview = caseTab('overview', 'Overview');
    const { view, navigate } = makeView({
      path: '/cases/case-details/TEST/Synthetic/1234567890123456/EXTRA-DETAILS',
      tabs: [overview],
      renderedLabels: ['Overview', 'Additional details'],
      appendedTabs: [additionalTab]
    });

    view.organiseTabPosition();
    await Promise.resolve();

    expect(navigate).toHaveBeenCalledWith([
      'cases', 'case-details', 'TEST', 'Synthetic', '1234567890123456', 'extra-details'
    ]);
    expect(view.selectedTabIndex).toBe(1);
    expect(view.tabGroup.selectedIndex).toBe(1);
  });

  it('uses the explicit default-focus tab before the case-type preference', async () => {
    const summary = caseTab('summary', 'Summary');
    const caseHistory = caseTab('history', 'History', true);
    const { view, navigate } = makeView({
      path: '/cases/case-details/TEST/PRLAPPS/1234567890123456',
      caseTypeId: 'PRLAPPS',
      tabs: [summary, caseHistory],
      renderedLabels: ['Summary', 'History']
    });

    view.organiseTabPosition();
    await Promise.resolve();

    expect(navigate).toHaveBeenCalledWith(
      ['cases', 'case-details', 'TEST', 'PRLAPPS', '1234567890123456'],
      { fragment: 'History' }
    );
    expect(view.selectedTabIndex).toBe(1);
  });

  it('prefers the configured case-type tab when it is found by label or id', async () => {
    const cases = [
      { tab: caseTab('overview', 'Summary'), rendered: ['Summary'] },
      { tab: caseTab('Summary', 'Case overview'), rendered: ['Case overview'] }
    ];

    for (const { tab, rendered } of cases) {
      const { view, navigate } = makeView({
        path: '/cases/case-details/TEST/PRLAPPS/1234567890123456',
        caseTypeId: 'PRLAPPS',
        tabs: [tab],
        renderedLabels: rendered
      });

      view.organiseTabPosition();
      await Promise.resolve();

      expect(navigate).toHaveBeenCalledWith(
        ['cases', 'case-details', 'TEST', 'PRLAPPS', '1234567890123456'],
        { fragment: tab.label }
      );
      expect(view.selectedTabIndex).toBe(0);
    }
  });

  it('falls back to the first rendered tab when the preferred case-type tab is hidden', async () => {
    const summary = caseTab('summary', 'Summary');
    const overview = caseTab('overview', 'Overview');
    const { view, navigate } = makeView({
      path: '/cases/case-details/TEST/PRLAPPS/1234567890123456',
      caseTypeId: 'PRLAPPS',
      tabs: [summary, overview],
      renderedLabels: ['Overview']
    });
    view.sortedTabs = [overview];

    view.organiseTabPosition();
    await Promise.resolve();

    expect(navigate).toHaveBeenCalledWith(
      ['cases', 'case-details', 'TEST', 'PRLAPPS', '1234567890123456'],
      { fragment: 'Overview' }
    );
    expect(view.selectedTabIndex).toBe(0);
  });

  it.each([
    ['roles-and-access', 'Roles and access'],
    ['tasks', 'Tasks'],
    ['hearings', 'Hearings']
  ])('normalizes the %s route to its rendered tab', async (pathSegment, label) => {
    const tab = caseTab(pathSegment, label);
    const { view, navigate } = makeView({
      path: `/cases/case-details/TEST/Synthetic/1234567890123456/${pathSegment}`,
      tabs: [tab],
      renderedLabels: [label]
    });

    view.organiseTabPosition();

    expect(view.selectedTabIndex).toBe(0);
    expect(navigate).toHaveBeenCalledWith(
      ['cases', 'case-details', 'TEST', 'Synthetic', '1234567890123456'],
      { fragment: label }
    );
  });

  it('selects the tab named by a banner link and leaves selection unchanged for an unknown label', () => {
    const { view } = makeView({
      path: '/cases',
      tabs: [caseTab('overview', 'Overview'), caseTab('flags', 'Case flags')],
      renderedLabels: ['Overview', 'Case flags']
    });

    view.onLinkClicked('Case flags');
    expect(view.selectedTabIndex).toBe(1);
    expect(view.tabGroup.selectedIndex).toBe(1);

    view.onLinkClicked('Missing tab');
    expect(view.selectedTabIndex).toBe(1);
    expect(view.tabGroup.selectedIndex).toBe(1);
  });
});
