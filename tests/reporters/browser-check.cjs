const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('@playwright/test');
const featureMapping = require('../feature-evidence-map.json');
const { verifyFeatureDrilldowns } = require('./feature-drilldown-check.cjs');
const checkStartedAt = performance.now();

async function checkKeyboardScroll(region) {
  await region.focus();
  assert.equal(await region.evaluate(element => document.activeElement === element), true, 'table region is keyboard focusable');
  assert.equal(await region.evaluate(element => element.scrollWidth > element.clientWidth), true,
    'mobile evidence table needs horizontal scrolling');
  const element = await region.elementHandle();
  const page = region.page();
  // Check both edges before the native arrow can leave a scroll animation in flight.
  await region.press('Home');
  await page.waitForFunction(target => target.scrollLeft === 0, element, { timeout: 3000 });
  await region.press('End');
  await page.waitForFunction(target => target.scrollLeft + target.clientWidth >= target.scrollWidth - 2,
    element, { timeout: 3000 });
  await region.press('Home');
  await page.waitForFunction(target => target.scrollLeft === 0, element, { timeout: 3000 });
  await region.press('ArrowRight');
  await page.waitForFunction(target => target.scrollLeft > 0, element, { timeout: 3000 });
}

async function main() {
  const report = path.resolve(process.argv[2] ?? 'test-results/odhin/browser/index.html');
  console.log(`[Odhín check] start ${new Date().toISOString()} view=${path.basename(path.dirname(report))}`);
  const traceDirectory = path.resolve(__dirname, '../../test-results/reporter-failure-traces');
  const tracePath = path.join(traceDirectory, `${path.basename(path.dirname(report))}-browser-check-failure-${randomUUID()}.zip`);
  fs.mkdirSync(traceDirectory, { recursive: true });
  const browser = await chromium.launch();
  let page;
  let context;
  let tracing = false;
  try {
    page = await browser.newPage();
    context = page.context();
    const fullTrace = process.argv.includes('--full-trace');
    await context.tracing.start({ screenshots: fullTrace, snapshots: fullTrace, sources: true });
    tracing = true;
    const errors = [];
    const unsafeRequests = [];
    page.on('request', request => {
      if (request.url().includes('report-injection.invalid')) unsafeRequests.push(request.url());
    });
    page.on('console', (message) => {
      if (message.type() === 'error') {
        errors.push(`console: ${message.text()}`);
      }
    });
    page.on('pageerror', (error) => errors.push(error.message));
    const reportLoadStartedAt = performance.now();
    console.log(`[Odhín check] phase report-load start ${new Date().toISOString()}`);
    await page.goto(pathToFileURL(report).href);
    const testListLength = page.locator('#test-list-table_length select');
    await testListLength.waitFor({ state: 'attached' });
    assert.equal(await testListLength.inputValue(), '100', 'test pagination defaults to 100 rows');
    assert.equal(await page.evaluate("jQuery('#test-list-table').DataTable().page.len()"), 100, 'the active DataTable defaults to 100 rows');
    const cache = path.basename(path.dirname(report)) === 'cache-upgrade';
    const diagnosticMatrix = process.argv.includes('--diagnostic-matrix');
    const withMatrix = !cache && !process.argv.includes('--browser-only');
    const unavailableCoverage = await page.locator('#source-coverage-evidence[data-evidence-state="unavailable"]').count() === 1;
    assert.ok(!unavailableCoverage || diagnosticMatrix, 'Unavailable source coverage requires diagnostic mode');
    const withCoverage = process.argv.includes('--source-coverage') || (diagnosticMatrix && unavailableCoverage);
    const expectedTabs = ['Dashboard', 'Tests'];
    if (!cache) expectedTabs.push('Browser contracts');
    if (withMatrix) expectedTabs.push('Feature evidence');
    if (withCoverage) expectedTabs.push('Source coverage');
    const tabs = page.getByRole('tablist', { name: 'Report views' });
    assert.deepEqual(await tabs.getByRole('tab').allTextContents().then(texts => texts.map(text => text.trim())), expectedTabs);
    assert.equal(await tabs.locator('.report-density, .report-reset').count(), 0, 'layout controls stay outside the view tabs');
    assert.equal(await tabs.evaluate(list => list.parentElement.firstElementChild === list), true, 'view tabs precede layout controls');
    const dashboard = tabs.getByRole('tab', { name: 'Dashboard', exact: true });
    assert.equal(await dashboard.getAttribute('aria-selected'), 'true');
    assert.equal(await page.locator('#TabDashboard #required-browser-evidence, #TabDashboard #feature-evidence-matrix, #TabDashboard #source-coverage-evidence').count(), 0);
    const metrics = page.locator('#TabDashboard .report-metrics');
    const initialMetrics = await metrics.boundingBox();
    assert.ok(initialMetrics && initialMetrics.y >= 0 && initialMetrics.y < page.viewportSize().height, 'Dashboard metrics are initially in view');
    await dashboard.focus();
    const lastTab = expectedTabs[expectedTabs.length - 1];
    for (const [key, label] of [['End', lastTab], ['Home', 'Dashboard'], ['ArrowLeft', lastTab], ['Home', 'Dashboard']]) {
      await page.keyboard.press(key);
      const selected = tabs.getByRole('tab', { name: label, exact: true });
      assert.equal(await selected.getAttribute('aria-selected'), 'true');
      assert.equal(await selected.evaluate(button => document.activeElement === button), true);
      assert.equal(await page.getByRole('tabpanel', { name: label, exact: true }).isVisible(), true);
    }
    const requiredEvidence = page.locator('#required-browser-evidence');
    const matrix = page.locator('#feature-evidence-matrix');
    const coverage = page.locator('#source-coverage-evidence');
    assert.equal(await coverage.count(), withCoverage ? 1 : 0);
    assert.equal(await requiredEvidence.count(), cache ? 0 : 1);
    assert.equal(await matrix.count(), withMatrix ? 1 : 0);
    console.log(`[Odhín check] phase report-load complete ${new Date().toISOString()} elapsedMs=${Math.round(performance.now() - reportLoadStartedAt)}`);
    const browserContractsStartedAt = performance.now();
    if (!cache) {
      assert.equal(await requiredEvidence.isVisible(), false);
      await dashboard.focus();
      await page.keyboard.press('ArrowRight');
      assert.equal(await tabs.getByRole('tab', { name: 'Tests', exact: true }).getAttribute('aria-selected'), 'true');
      await page.keyboard.press('ArrowRight');
      const panel = page.getByRole('tabpanel', { name: 'Browser contracts' });
      assert.equal(await panel.locator('#required-browser-evidence').isVisible(), true);
      assert.equal(await requiredEvidence.evaluate(section => getComputedStyle(section).borderRadius), '16px');
      const identity = requiredEvidence.locator('details', { has: page.getByText('Run identity and provenance', { exact: true }) });
      assert.equal(await identity.count(), 1);
      assert.equal(await identity.locator('p').isVisible(), false);
      const contracts = requiredEvidence.getByRole('region');
      if (!await contracts.count()) {
        assert.ok(diagnosticMatrix, 'a complete browser report must include its required outcome table');
        assert.equal(await requiredEvidence.locator('.required-browser-evidence-unavailable').isVisible(), true);
      } else {
        assert.equal(await contracts.locator('thead th').first().evaluate(cell => getComputedStyle(cell).position), 'sticky');
        assert.equal(await contracts.locator('tbody th').first().evaluate(cell => getComputedStyle(cell).position), 'sticky');
        await page.setViewportSize({ width: 390, height: 844 });
        await contracts.focus();
        const tableRegion = await contracts.elementHandle();
        await page.keyboard.down('ArrowRight');
        try {
          await page.waitForFunction(element => element.scrollLeft > 0, tableRegion, { timeout: 3000 });
        } finally {
          await page.keyboard.up('ArrowRight');
        }
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
      }
    }
    if (!cache) console.log(`[Odhín check] phase browser-contracts complete ${new Date().toISOString()} elapsedMs=${Math.round(performance.now() - browserContractsStartedAt)}`);
    const featureMatrixStartedAt = performance.now();
    if (withMatrix) {
      await page.setViewportSize({ width: 1280, height: 720 });
      await tabs.getByRole('tab', { name: 'Feature evidence' }).click();
      assert.equal(await page.getByRole('tabpanel', { name: 'Feature evidence' }).locator('#feature-evidence-matrix').isVisible(), true);
      assert.equal(await requiredEvidence.isVisible(), false);
      assert.equal(await matrix.evaluate(section => getComputedStyle(section).borderRadius), '16px');
      assert.equal(await matrix.locator('thead th').first().evaluate(cell => getComputedStyle(cell).position), 'sticky');
      assert.equal(await matrix.locator('tbody th').first().evaluate(cell => getComputedStyle(cell).position), 'sticky');
      const provenance = matrix.locator('details', { has: page.getByText('Run identity and provenance', { exact: true }) });
      assert.equal(await provenance.count(), 1);
      assert.equal(await provenance.locator('p').isVisible(), false);
      await provenance.locator('summary').click();
      assert.match(await provenance.innerText(), /source snapshot .*run .*attempt/i);
      await provenance.locator('summary').click();
      const scope = matrix.locator('details', { has: page.getByText('Migration scope and remaining gaps', { exact: true }) });
      assert.equal(await scope.getAttribute('open'), null);
      await scope.locator('summary').click();
      const gapItems = scope.locator('.feature-evidence-gaps > li');
      assert.deepEqual((await gapItems.allTextContents()).map(text => text.trim()), featureMapping.unmigrated,
        'migration gaps remain complete and separately readable');
      const readability = await gapItems.first().evaluate(item => {
        const style = getComputedStyle(item);
        const list = item.parentElement;
        return { lineHeight: parseFloat(style.lineHeight), fontSize: parseFloat(style.fontSize), listStyle: style.listStyleType,
          maxWidth: getComputedStyle(list).maxWidth,
          itemCount: list.children.length };
      });
      assert.equal(readability.itemCount, featureMapping.unmigrated.length);
      assert.equal(readability.listStyle, 'disc', 'scope notes keep visible list markers');
      assert.ok(readability.lineHeight >= readability.fontSize * 1.4, 'scope notes use comfortable line spacing');
      assert.notEqual(readability.maxWidth, 'none', 'scope notes have a readable line-length limit');
      await scope.locator('summary').click();
      const rows = matrix.locator('tbody tr');
      const expectedFeatures = [...featureMapping.features, ...featureMapping.suiteGroups, ...featureMapping.fallbacks].map(row => row.feature);
      assert.deepEqual(await rows.locator('th[scope="row"]').allTextContents(), expectedFeatures, 'mapped features are rendered in order');
      assert.equal(await rows.filter({ visible: true }).count(), expectedFeatures.length, 'every mapped feature is visible');
      assert.equal(await matrix.getByText('Not mapped', { exact: true }).first().isVisible(), true, 'unmapped layers are visible');
      assert.equal(await matrix.getByText('Required test outcomes only, not coverage or a complete feature inventory. Unclassified groups and unmapped layers make no feature claim. The aggregate contract gate and CI determine acceptance.', { exact: true }).isVisible(), true, 'coverage limitation is visible');
      if (diagnosticMatrix) {
        assert.equal(await matrix.getByText('Unavailable: run or gate incomplete', { exact: true }).first().isVisible(), true, 'diagnostic evidence is visibly unavailable');
        assert.equal(await matrix.getByText(/required cases passed/).count(), 0, 'diagnostic matrix cannot claim verified evidence');
      } else {
        assert.equal(await matrix.getByText(/required cases passed/).first().isVisible(), true, 'verified mapped evidence is visible');
        assert.equal(await matrix.getByText('Unavailable: run or gate incomplete', { exact: true }).count(), 0, 'successful report has no unavailable mapped evidence');
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await checkKeyboardScroll(matrix.getByRole('region', { name: 'Feature evidence table' }));
      await page.setViewportSize({ width: 1280, height: 720 });
    }
    if (withMatrix) console.log(`[Odhín check] phase feature-matrix complete ${new Date().toISOString()} elapsedMs=${Math.round(performance.now() - featureMatrixStartedAt)}`);
    const sourceCoverageStartedAt = performance.now();
    if (withCoverage) {
      await tabs.getByRole('tab', { name: 'Source coverage', exact: true }).click();
      assert.equal(await page.getByRole('tabpanel', { name: 'Source coverage' }).locator('#source-coverage-evidence').isVisible(), true);
      assert.equal(await coverage.evaluate(section => getComputedStyle(section).borderRadius), '16px');
      if (unavailableCoverage) {
        assert.ok(diagnosticMatrix, 'Unavailable source coverage requires diagnostic mode');
        assert.equal(await coverage.getByText('Source coverage is unavailable because this run’s evidence could not be verified. No coverage or acceptance claim is made. Inspect the retained run diagnostics.', { exact: true }).isVisible(), true);
        assert.equal(await coverage.locator('table, a').count(), 0, 'unavailable coverage has no metrics or source-detail links');
        assert.doesNotMatch(await coverage.textContent(), /[0-9%]/, 'unavailable coverage makes no numeric claim');
      } else {
        const summary = JSON.parse(fs.readFileSync(path.join(path.dirname(report), 'source-coverage/summary.json'), 'utf8'));
        assert.equal(await coverage.getByText(summary.scope, { exact: true }).isVisible(), true);
        const rows = coverage.locator('tbody tr');
        const layers = [...Object.entries(summary.layers).map(([name, result]) => [name, result.aggregate]), ['Combined', summary.aggregate]];
        assert.deepEqual(await rows.locator('th').allTextContents(), layers.map(([name]) => name));
        const expectedCells = layers.map(([, aggregate]) => ['lines', 'statements', 'functions', 'branches'].map(key =>
          `${aggregate[key].pct === null ? 'Unknown' : aggregate[key].pct + '%'} (${aggregate[key].covered}/${aggregate[key].total})`));
        const actualCells = await rows.evaluateAll(items => items.map(row => [...row.querySelectorAll('td')].map(cell => cell.textContent)));
        assert.deepEqual(actualCells, expectedCells, 'displayed metrics match the verified summary');
        await page.setViewportSize({ width: 390, height: 844 });
        await checkKeyboardScroll(coverage.getByRole('region', { name: 'Source coverage metrics' }));
        const link = coverage.getByRole('link', { name: 'Open source coverage', exact: true });
        const [sourceDetail] = await Promise.all([
          context.waitForEvent('page'),
          link.click({ modifiers: ['ControlOrMeta'] })
        ]);
        try {
          await sourceDetail.waitForURL(pathToFileURL(path.join(path.dirname(report), 'source-coverage/index.html')).href);
          assert.ok(await sourceDetail.locator('.coverage-summary tbody tr').count() > 0, 'the linked owned-source report loads');
        } finally {
          await sourceDetail.close();
        }
      }
    }
    if (withCoverage) console.log(`[Odhín check] phase source-coverage complete ${new Date().toISOString()} elapsedMs=${Math.round(performance.now() - sourceCoverageStartedAt)}`);
    const dashboardStartedAt = performance.now();
    await page.setViewportSize({ width: 1280, height: 720 });
    await dashboard.click();
    const returnedMetrics = await metrics.boundingBox();
    assert.ok(returnedMetrics && returnedMetrics.y >= 0 && returnedMetrics.y < page.viewportSize().height, 'returning to Dashboard shows its metrics');
    assert.equal(await page.locator('#report-injected').count(), 0, 'metadata cannot inject HTML elements');
    assert.equal(await page.evaluate(() => Boolean(globalThis['__reportInjected'])), false, 'metadata cannot execute scripts');
    await page.locator('.report-metric').first().waitFor();
    assert.equal(await page.locator('.report-metric').count(), 4, 'four dashboard metrics render');
    assert.equal(await page.evaluate("jQuery('#test-list-table').DataTable().page.len()"), 100, 'test results default to 100 rows per page');
    assert.deepEqual(await page.locator('.report-grid .report-panel .info-box-header').allTextContents().then((titles) => titles.map((title) => title.replace(/[⠿↗]/g, '').trim())),
      ['Feature Overview', 'Run info', 'Global Summary', 'Projects Summary', 'Status by project'], 'responsive dashboard panels render in order');
    assert.equal(await page.locator('.report-grid .report-panel').first().evaluate((element) => getComputedStyle(element).gridColumn), '1 / -1', 'feature overview spans the dashboard');
    assert.equal(await page.locator('.report-panel > .odhin-thin-border').first().evaluate((element) => getComputedStyle(element).borderRadius), '16px', 'external presentation CSS loads');
    const total = Number((await page.locator('.report-metric strong').first().textContent()).trim());
    assert.ok(total > 0, 'run metric contains test results');
    const visibleRows = await page.locator('#test-list-table tbody tr').count();
    const tableInfo = await page.locator('#test-list-table_info').textContent();
    const tableInfoMatch = tableInfo?.match(/of\s+(\d+)\s+entries/);
    assert.ok(tableInfoMatch, 'test table pagination reports the final-result total');
    const reportedRows = Number(tableInfoMatch[1]);
    assert.ok(
      Math.max(visibleRows, reportedRows) >= total,
      'test rows cover final results and possible retries'
    );
    console.log(`[Odhín check] phase dashboard complete ${new Date().toISOString()} elapsedMs=${Math.round(performance.now() - dashboardStartedAt)}`);
    await verifyFeatureDrilldowns(page, reportedRows);
    await page.locator('#feature-tests-0 .feature-test-steps').first().click();
    const modal = page.locator('.modal.show').last();
    await modal.waitFor();
    assert.equal(await modal.locator('.result-tab-header button.active').textContent().then((text) => text.trim()), 'Steps', 'View steps opens the native test steps tab');
    assert.ok(await modal.locator('.result-tabcontent[style*="display: block"] .stepLine').count(), 'native test steps render');
    if ((await page.locator('#test-list-table').textContent()).includes('axe label')) {
      assert.ok((await modal.locator('.stepLine').allTextContents()).some(text => text.includes('</body>') && text.includes('<script')), 'hostile step metadata remains literal text');
    }
    if (process.argv.includes('--failure-artifacts')) {
      await modal.getByRole('button', { name: 'Errors', exact: true }).click();
      const failure = modal.locator('[id^="TabErrors-"]');
      assert.equal(await failure.isVisible(), true);
      assert.match(await failure.innerText(), /Expected: 2/);
      await modal.getByRole('button', { name: 'Screenshots', exact: true }).click();
      const screenshot = modal.locator('[id^="TabScreenshots-"] img').first();
      await screenshot.waitFor();
      assert.ok(await screenshot.evaluate(image => image instanceof HTMLImageElement && image.naturalWidth > 0));
      await modal.getByRole('button', { name: 'Trace', exact: true }).click();
      const trace = modal.locator('[id^="TabTrace-"]');
      const download = trace.locator('a[download]');
      assert.equal(await download.isVisible(), true);
      const downloaded = page.waitForEvent('download');
      await download.click();
      assert.equal((await downloaded).suggestedFilename(), 'trace.zip');
      const viewer = trace.getByRole('link', { name: 'Open in Playwright Trace Viewer' });
      assert.equal(await viewer.isVisible(), true);
      assert.equal(new URL(await viewer.getAttribute('href')).origin, 'https://trace.playwright.dev');
      assert.equal(await modal.getByRole('button', { name: 'Video', exact: true }).count(), 0);
    }
    await modal.locator('[data-bs-dismiss="modal"]').first().click();
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `report fits the ${width}px viewport`);
    }
    assert.deepEqual(errors, [], 'report JavaScript has no console or page errors');
    assert.deepEqual(unsafeRequests, [], 'metadata cannot initiate network requests');
    await context.tracing.stop();
    tracing = false;
  } catch (error) {
    if (page && !page.isClosed()) {
      const screenshotPath = tracePath.replace(/\.zip$/, '.png');
      try {
        await page.screenshot({ path: screenshotPath, timeout: 5000 });
        console.error(`Odhín browser-check screenshot: ${screenshotPath}`);
      } catch (screenshotError) {
        console.error(`Unable to save Odhín browser-check screenshot: ${screenshotError.message}`);
      }
    }
    if (tracing) {
      try {
        await context.tracing.stop({ path: tracePath });
        console.error(`Odhín browser-check trace: ${tracePath}`);
      } catch (traceError) {
        console.error(`Unable to save Odhín browser-check trace: ${traceError.message}`);
      }
    }
    throw error;
  } finally {
    await browser.close();
  }
}

main().then(() => {
  console.log(`[Odhín check] completed ${new Date().toISOString()} elapsedMs=${Math.round(performance.now() - checkStartedAt)}`);
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
