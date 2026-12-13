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
  const groups = [];
  for (let index = 0; index < featureCount; index += 1) {
    const toggle = toggles.nth(index);
    await toggle.click();
    groups.push(await page.locator(`#feature-tests-${index}`).evaluate(row => ({
      id: row.id,
      visible: !row.hidden && row.getClientRects().length > 0,
      tests: row.querySelectorAll('li').length,
      steps: row.querySelectorAll('.feature-test-steps').length
    })));
    await toggle.click();
    if ((index + 1) % 10 === 0 || index + 1 === featureCount) {
      console.log(`[Odhín check] drilldown progress groups=${index + 1}/${featureCount} elapsedMs=${Math.round(performance.now() - startedAt)}`);
    }
  }
  await toggles.nth(0).click();
  assertFeatureDrilldowns(groups, featureCount, reportedRows);
  console.log(`[Odhín check] drilldown completed ${new Date().toISOString()} elapsedMs=${Math.round(performance.now() - startedAt)} groups=${featureCount}`);
}

module.exports = { assertFeatureDrilldowns, verifyFeatureDrilldowns };
