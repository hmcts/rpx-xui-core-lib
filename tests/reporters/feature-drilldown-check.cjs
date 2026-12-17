const assert = require('node:assert/strict');

function assertFeatureDrilldowns(groups, detailRows, reportedRows) {
  assert.ok(groups.length > 0, 'report contains a feature group');
  assert.equal(detailRows, groups.length, 'every feature group has one detail row');
  const targets = new Set();
  for (const [index, group] of groups.entries()) {
    const id = `feature-tests-${index}`;
    assert.equal(group.id, id, 'feature detail rows retain their toggle order');
    assert.equal(group.controls, id, `feature ${index + 1} points at its detail row`);
    assert.equal(group.hidden, true, `feature ${index + 1} starts collapsed`);
    assert.equal(group.expanded, 'false', `feature ${index + 1} has a collapsed toggle`);
    assert.equal(group.enabled, true, `feature ${index + 1} has an operable toggle`);
    assert.ok(group.targets.length > 0, `feature ${index + 1} drill-down exposes tests`);
    assert.equal(group.targets.length, group.summary, `feature ${index + 1} matches its reported test count`);
    assert.deepEqual([...group.targets].sort((left, right) => left.localeCompare(right, 'en')),
      [...group.expected].sort((left, right) => left.localeCompare(right, 'en')), `feature ${index + 1} has its exact test results`);
    assert.equal(group.steps, group.targets.length, `feature ${index + 1} exposes one step link per test`);
    for (const target of group.targets) {
      assert.ok(target?.startsWith('#') && !targets.has(target), 'each rendered result has one feature group');
      targets.add(target);
    }
  }
  assert.equal(targets.size, reportedRows, 'feature groups account for every rendered report result row');
}

async function verifyFeatureDrilldowns(page, reportedRows) {
  const startedAt = performance.now();
  const toggles = page.locator('#odhin-feature-summary .feature-toggle');
  const { groups, detailRows } = await toggles.evaluateAll(buttons => {
    const jquery = Reflect.get(window, 'jQuery');
    const table = jquery('#test-list-table').DataTable();
    const featureColumn = table.columns().header().toArray().findIndex(cell => cell.textContent.trim() === 'Feature');
    if (featureColumn < 0) throw new Error('The result table has no Feature column');
    const expectedByFeature = new Map();
    for (const row of table.rows().nodes().toArray()) {
      const feature = row.cells[featureColumn].textContent.trim();
      if (!expectedByFeature.has(feature)) expectedByFeature.set(feature, []);
      expectedByFeature.get(feature).push(row.dataset.bsTarget);
    }
    return {
      detailRows: document.querySelectorAll('#odhin-feature-summary tr.feature-tests').length,
      groups: buttons.map(button => {
        const row = button.closest('tr');
        const detail = row.nextElementSibling;
        const items = [...(detail?.querySelector('ul')?.children ?? [])];
        return {
          id: detail?.id,
          controls: button.getAttribute('aria-controls'),
          expanded: button.getAttribute('aria-expanded'),
          hidden: detail?.hidden,
          enabled: button instanceof HTMLButtonElement && !button.matches(':disabled') &&
            button.getAttribute('aria-disabled') !== 'true' && button.getClientRects().length > 0 &&
            getComputedStyle(button).visibility === 'visible',
          summary: Number(row.cells[1]?.textContent.trim()),
          expected: expectedByFeature.get(button.textContent.trim()) ?? [],
          targets: items.map(item => item.dataset.testTarget),
          steps: items.filter(item => item.querySelectorAll('.feature-test-steps').length === 1).length
        };
      })
    };
  });
  assertFeatureDrilldowns(groups, detailRows, reportedRows);

  // Every generated group is checked above. Exercise the shared toggle at both ends and in the middle.
  const interactive = [...new Set([groups.length - 1, Math.floor(groups.length / 2), 0])];
  for (const index of interactive) {
    const toggle = toggles.nth(index);
    const detail = page.locator(`#feature-tests-${index}`);
    await toggle.press('Enter');
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
    assert.equal(await detail.isVisible(), true, `feature ${index + 1} opens from the keyboard`);
    await toggle.press('Space');
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(await detail.isVisible(), false, `feature ${index + 1} closes from the keyboard`);
  }
  await toggles.first().click();
  console.log(`[Odhín check] drilldown completed ${new Date().toISOString()} elapsedMs=${Math.round(performance.now() - startedAt)} groups=${groups.length} interactive=${interactive.length}`);
}

module.exports = { assertFeatureDrilldowns, verifyFeatureDrilldowns };
