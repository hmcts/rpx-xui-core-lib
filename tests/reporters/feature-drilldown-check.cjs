const assert = require('node:assert/strict');

function assertFeatureDrilldowns(groups, featureCount, reportedRows) {
  assert.ok(featureCount > 0, 'report contains a feature group');
  assert.equal(groups.length, featureCount, 'every feature group has one detail row');
  let groupedTests = 0;
  for (const [index, group] of groups.entries()) {
    assert.equal(group.id, `feature-tests-${index}`, 'feature detail rows retain their toggle order');
    assert.equal(group.visible, true, `feature ${index + 1} drill-down is visible after its real toggle click`);
    assert.ok(group.tests > 0, `feature ${index + 1} drill-down exposes tests`);
    assert.equal(group.steps, group.tests, `feature ${index + 1} exposes step links`);
    groupedTests += group.tests;
  }
  assert.equal(groupedTests, reportedRows, 'feature groups account for every rendered report result row');
}

async function verifyFeatureDrilldowns(page, reportedRows) {
  const startedAt = performance.now();
  const toggles = page.locator('#odhin-feature-summary .feature-toggle');
  const featureCount = await toggles.count();
  assert.ok(featureCount > 0, 'report contains a feature group');
  console.log(`[Odhín check] drilldown start ${new Date().toISOString()} groups=${featureCount}`);
  // Each expansion changes the rendered report; preserve real click order before reading it.
  let sequence = Promise.resolve();
  for (let index = 0; index < featureCount; index += 1) sequence = sequence.then(() => toggles.nth(index).click());
  await sequence;
  const groups = await page.locator('#odhin-feature-summary tbody > tr.feature-tests').evaluateAll(rows => rows.map(row => ({
    id: row.id,
    visible: !row.hidden && row.getClientRects().length > 0,
    tests: row.querySelectorAll('li').length,
    steps: row.querySelectorAll('.feature-test-steps').length
  })));
  assertFeatureDrilldowns(groups, featureCount, reportedRows);
  console.log(`[Odhín check] drilldown completed ${new Date().toISOString()} elapsedMs=${Math.round(performance.now() - startedAt)} groups=${featureCount}`);
}

module.exports = { assertFeatureDrilldowns, verifyFeatureDrilldowns };
