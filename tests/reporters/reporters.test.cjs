const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { test } = require('node:test');
const { parse } = require('node-html-parser');
const { chromium } = require('@playwright/test');
const OdhinReporter = require('odhin-reports-playwright').default;
const AdaptiveReporter = require('./odhin-adaptive.reporter.cjs');
const { deriveFeatureName, enhanceGeneratedReport } = require('./odhin-report-enhancer.cjs');
const { publishReport, slugifyBranch, validateSource, stagePagesSnapshot } = require('./odhin-site-publisher.cjs');

const root = path.resolve(__dirname, '../..');
const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'core-odhin-self-check-'));

test('full Odhín browser report is checked once after all report evidence is attached', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const sequence = manifest.scripts['test:all:sequence'];
  assert.doesNotMatch(sequence, /browser-check\.cjs test-results\/odhin\/browser\/index\.html/);
  assert.match(sequence, /browser-check\.cjs test-results\/odhin\/cache-upgrade\/index\.html/);

  const runner = fs.readFileSync(path.join(root, 'scripts/run-evidence-suite.mjs'), 'utf8');
  const aggregate = runner.indexOf('writeFeatureMatrix(process.cwd()');
  const coverage = runner.indexOf('attachSourceCoverageSection(process.cwd()');
  const verify = runner.indexOf("browser-check.cjs', 'test-results/odhin/browser/index.html'");
  const threshold = runner.indexOf('assertEditorCoverageTarget(coverage.layers.editor.aggregate)');
  assert.equal((runner.match(/browser-check\.cjs/g) ?? []).length, 1, 'the aggregate browser report is checked exactly once');
  assert.ok(aggregate >= 0 && coverage > aggregate && verify > coverage, 'the final report check follows feature and coverage evidence');
  assert.ok(runner.indexOf('if (result.status === 0) {') < coverage && runner.indexOf('process.exitCode = result.status ?? 1') > verify,
    'coverage attachment runs after either suite outcome and does not replace its exit status');
  assert.match(runner, /if \(result\.status === 0\) throw error;/, 'evidence failures remain fatal when the suite passed');
  assert.match(runner, /console\.error\('Unable to add source coverage to the failed run report:/,
    'reporting errors are logged without replacing the original failed suite result');
  assert.match(runner, /result\.status === 0 \? \[\] : \['--diagnostic-matrix'\]/,
    'a failed suite verifies its visibly incomplete feature matrix in diagnostic mode');
  assert.ok(threshold > verify, 'the Editor coverage gate runs after the coverage evidence is published and browser checked');
});

test('full validation has enough time for the complete Odhín browser report check', () => {
  const workflow = require('js-yaml').load(fs.readFileSync(path.join(root, '.github/workflows/ci.yml'), 'utf8'));
  const job = workflow.jobs.build;
  assert.ok(job, 'CI build job is defined');
  const jobTimeout = job['timeout-minutes'];
  const buildTimeout = job.steps.find(step => step.name === 'Build and verify required contracts')?.['timeout-minutes'];
  assert.ok(buildTimeout >= 70, 'the full suite and report verification need more than the observed 65-minute limit');
  assert.ok(jobTimeout >= buildTimeout + 5, 'the build job keeps cleanup time after required validation');
});

test('generated Odhín test tables use 100 rows without restoring a saved smaller page size', () => {
  const output = path.join(workspace, 'generated-page-size-report');
  const script = path.join(output, 'js/datatable.js');
  fs.mkdirSync(path.dirname(script), { recursive: true });
  fs.writeFileSync(script, [
    `$("#test-list-table").DataTable({pageLength:100,lengthMenu:[10,25,50,100],stateSave:true,stateDuration:-1});`,
    `$('#test-list-table').DataTable({});`,
  ].join('\n'));

  enhanceGeneratedReport(output, []);

  const generated = fs.readFileSync(script, 'utf8');
  assert.equal((generated.match(/pageLength:100/g) ?? []).length, 2);
  assert.doesNotMatch(generated, /stateSave|stateDuration/);
});
const hostileText = '</body><script id="report-injected">globalThis.__reportInjected=true;fetch("https://report-injection.invalid/")</script><label>axe label</label><input> $& $` $\'';

test('core browser features use the feature directory while preserving other naming rules', () => {
  const posix = '/work/core/tests/browser/validation/accessibility.spec.mjs';
  const windows = 'C:\\work\\core\\tests\\browser\\i18n\\translation.spec.mjs';
  assert.equal(deriveFeatureName(posix), 'validation');
  assert.equal(deriveFeatureName(windows), 'i18n');
  assert.equal(deriveFeatureName(posix, ['chromium', posix, 'outer suite', 'nested suite', 'test']), 'nested suite');
  assert.equal(deriveFeatureName('/work/core/tests/cache-upgrade/cache.spec.mjs'), 'cache-upgrade');
  assert.equal(deriveFeatureName('/work/playwright_tests_new/integration/test/cases/flow.spec.ts'), 'cases');
});

for (const failing of [false, true]) {
  test(`real patched reporter renders ${failing ? 'failed' : 'passed'} test evidence`, { timeout: 360_000 }, async () => {
    const fixture = path.join(workspace, failing ? 'failed' : 'passed');
    fs.mkdirSync(fixture);
    const validationDir = path.join(fixture, 'tests/browser/validation');
    const i18nDir = path.join(fixture, 'tests/browser/i18n');
    fs.mkdirSync(validationDir, { recursive: true });
    fs.mkdirSync(i18nDir, { recursive: true });
    fs.writeFileSync(path.join(validationDir, 'report<metadata>.spec.cjs'), `const {test, expect} = require(${JSON.stringify(require.resolve('@playwright/test'))});
test(${JSON.stringify('representative report case ' + hostileText)}, async ({ page }, testInfo) => {
  await page.setContent('<main><h1>Reporter fixture</h1></main>');
  testInfo.annotations.push({ type: ${JSON.stringify(hostileText)}, description: ${JSON.stringify(hostileText)} });
  await test.step(${JSON.stringify('check expected result ' + hostileText)}, async () => { console.log('self-check output'); expect(1, ${JSON.stringify(hostileText)}).toBe(${failing ? 2 : 1}); });
});\n`);
    if (!failing) fs.writeFileSync(path.join(i18nDir, 'translation.spec.cjs'), `const {test} = require(${JSON.stringify(require.resolve('@playwright/test'))}); test('translation case', async () => { await test.step(${JSON.stringify('check ' + hostileText)}, async () => {}); });\n`);
    const { reporters } = await import('./config.mjs');
    const projectName = 'Chromium "quoted" ' + hostileText;
    const requiredBrowserContracts = [
      { projectName, title: 'representative report case ' + hostileText, feature: 'validation', file: 'tests/browser/validation/report<metadata>.spec.cjs' },
      { projectName, title: 'translation case', feature: 'i18n', file: 'tests/browser/i18n/translation.spec.cjs' },
      { projectName, title: 'not selected', feature: 'validation', file: 'tests/browser/validation/report<metadata>.spec.cjs' },
    ];
    fs.mkdirSync(path.join(fixture, 'native'));
    fs.writeFileSync(path.join(fixture, 'native/browser.json'), '{"stale":true}');
    const productionReporters = reporters('browser').filter(([name]) => name !== 'json').map(([name, options]) => {
      if (!options) return [name];
      const odhin = name.endsWith('odhin-adaptive.reporter.cjs');
      return [name, { ...options,
        ...(odhin ? { title: 'RPX XUI Core ' + hostileText, project: 'Core ' + hostileText, release: hostileText, testEnvironment: hostileText, requiredBrowserContracts } : {}),
        ...(options.outputFolder ? { outputFolder: path.join(fixture, odhin ? 'report/browser' : `native/${name}`) } : {}),
        ...(options.outputFile ? { outputFile: path.join(fixture, 'native', path.basename(options.outputFile)) } : {}),
      }];
    });
    fs.writeFileSync(path.join(fixture, 'tests/browser/playwright.config.mjs'), `export default {testDir: ${JSON.stringify(path.join(fixture, 'tests'))}, retries: 0, use: {trace: 'retain-on-failure', screenshot: 'only-on-failure', video: 'off'}, outputDir: ${JSON.stringify(path.join(fixture, 'artifacts'))}, projects: [{name: ${JSON.stringify('Chromium "quoted" ' + hostileText)}}], reporter: ${JSON.stringify(productionReporters)}};`);
    const run = spawnSync(process.execPath, [path.join(root, 'node_modules/@playwright/test/cli.js'), 'test', '-c', path.join(fixture, 'tests/browser/playwright.config.mjs')], { cwd: root, encoding: 'utf8', timeout: 90_000, env: { ...process.env, CI: 'true', PW_ODHIN_LIGHTWEIGHT: 'false' } });
    assert.equal(run.status, failing ? 1 : 0, run.stdout + run.stderr);
    assert.deepEqual(validateSource(path.join(fixture, 'report')), ['browser']);
    const html = fs.readFileSync(path.join(fixture, 'report/browser/index.html'), 'utf8');
    assert.ok(html.includes('representative report case'));
    assert.ok(html.includes('./presentation/report.css'));
    assert.ok(html.includes('./presentation/report.js'));
    assert.ok(html.includes('&lt;script'));
    assert.ok(!html.includes('{{.TestCases}}'), 'replacement tokens in metadata remain literal');
    assert.ok(!html.includes('data:image/'));
    const evidence = parse(html).querySelector('#required-browser-evidence');
    assert.ok(evidence);
    assert.equal(evidence.classList.contains('required-browser-evidence-card'), true, 'required browser evidence is rendered as a report card');
    assert.equal(evidence.querySelector('.info-box-header h2')?.text.trim(), 'Required browser-contract evidence');
    assert.ok(evidence.querySelector('.required-browser-evidence-content table.table'), 'required browser evidence uses the report table treatment');
    const validation = evidence.querySelectorAll('tbody tr').find(row => row.querySelector('th')?.text.trim() === 'validation').querySelectorAll('td').map(cell => Number(cell.text));
    assert.deepEqual(validation, [failing ? 0 : 1, failing ? 1 : 0, 0, 1, 0]);
    assert.equal(fs.readFileSync(path.join(fixture, 'native/browser.json'), 'utf8'), '{"stale":true}');
    if (!failing) {
      const features = parse(html).querySelectorAll('#odhin-feature-summary tbody tr').map((row) => row.querySelector('td')?.text.trim());
      assert.deepEqual(features.sort(), ['i18n', 'validation']);
    }
    if (failing) {
      const logs = fs.readdirSync(path.join(fixture, 'report/browser/logs'));
      assert.equal(logs.length, 1);
      assert.match(fs.readFileSync(path.join(fixture, 'report/browser/logs', logs[0]), 'utf8'), /self-check output/);
      const artifacts = fs.readdirSync(path.join(fixture, 'artifacts'), { recursive: true }).map(String);
      const retained = fs.readdirSync(path.join(fixture, 'report/browser'), { recursive: true }).map(String);
      for (const [folder, suffix] of [['traces', 'trace.zip'], ['screenshots', '.png']]) {
        const source = artifacts.find(file => file.endsWith(suffix));
        const copy = retained.find(file => file.startsWith(folder + path.sep) && file.endsWith(suffix));
        assert.ok(source && copy, 'report retains the original ' + folder);
        assert.deepEqual(fs.readFileSync(path.join(fixture, 'report/browser', copy)), fs.readFileSync(path.join(fixture, 'artifacts', source)));
      }
      assert.equal([...artifacts, ...retained].some(file => /\.(webm|mp4)$/i.test(file)), false);
      // Exercise the aggregate writer after the reporter has finished, as in CI.
      fs.mkdirSync(path.join(fixture, 'test-results'));
      fs.symlinkSync(path.join(fixture, 'report'), path.join(fixture, 'test-results/odhin'), 'dir');
      for (const file of ['feature-evidence-map.json', 'contracts.json']) {
        fs.copyFileSync(path.join(root, 'tests', file), path.join(fixture, 'tests', file));
      }
      const { writeFeatureMatrix } = await import('../../scripts/feature-evidence-matrix.mjs');
      writeFeatureMatrix(fixture, { runId: 'reporter-self-check' }, false);
    }
    const browser = spawnSync(process.execPath, [path.join(__dirname, 'browser-check.cjs'), path.join(fixture, 'report/browser/index.html'), ...(failing ? ['--diagnostic-matrix', '--failure-artifacts'] : ['--browser-only'])], { cwd: root, encoding: 'utf8', timeout: failing ? 180_000 : 90_000 });
    assert.equal(browser.status, 0, browser.error ? String(browser.error) : browser.stdout + browser.stderr);
    if (failing) {
      const unavailableRoot = path.join(workspace, 'unavailable-coverage');
      const unavailableReport = path.join(unavailableRoot, 'test-results/odhin/browser');
      fs.cpSync(path.join(fixture, 'report/browser'), unavailableReport, { recursive: true });
      const { attachSourceCoverageSection } = await import('../../scripts/source-coverage-report.mjs');
      assert.throws(() => attachSourceCoverageSection(unavailableRoot, { runId: 'reporter-self-check', invocationId: randomUUID() }), /ENOENT/);
      const diagnostic = spawnSync(process.execPath, [path.join(__dirname, 'browser-check.cjs'), path.join(unavailableReport, 'index.html'), '--diagnostic-matrix', '--failure-artifacts'], { cwd: root, encoding: 'utf8', timeout: 180_000 });
      assert.equal(diagnostic.status, 0, diagnostic.error ? String(diagnostic.error) : diagnostic.stdout + diagnostic.stderr);
      const unverified = spawnSync(process.execPath, [path.join(__dirname, 'browser-check.cjs'), path.join(unavailableReport, 'index.html')], { cwd: root, encoding: 'utf8', timeout: 45_000 });
      assert.equal(unverified.status, 1, 'unavailable coverage cannot pass non-diagnostic acceptance');
      assert.match(unverified.stderr, /Unavailable source coverage requires diagnostic mode/);
    }
    if (!failing) {
      const missingMatrix = spawnSync(process.execPath, [path.join(__dirname, 'browser-check.cjs'), path.join(fixture, 'report/browser/index.html')], { cwd: root, encoding: 'utf8', timeout: 45_000 });
      assert.equal(missingMatrix.status, 1, 'a pre-aggregate report cannot pass the complete browser check');
      assert.match(missingMatrix.stderr, /Feature evidence/);
      const failureTrace = missingMatrix.stderr.match(/Odhín browser-check trace: (.+\.zip)/)?.[1];
      assert.ok(failureTrace, 'browser-check failure reports its retained trace path');
      assert.ok(fs.existsSync(failureTrace), 'browser-check failure writes its trace to disk');
      const failureScreenshot = missingMatrix.stderr.match(/Odhín browser-check screenshot: (.+\.png)/)?.[1];
      assert.ok(failureScreenshot && fs.existsSync(failureScreenshot), 'browser-check failure retains a screenshot without a full trace recording');
      const followup = spawnSync(process.execPath, [path.join(__dirname, 'browser-check.cjs'), path.join(fixture, 'report/browser/index.html'), '--browser-only'], { cwd: root, encoding: 'utf8', timeout: 90_000 });
      assert.equal(followup.status, 0, followup.error ? String(followup.error) : followup.stdout + followup.stderr);
      assert.ok(fs.existsSync(failureTrace), 'a later successful browser check must not remove the earlier failure trace');
    }
    console.log(`Retained ${failing ? 'failed' : 'passed'} reporter self-check at ${fixture}`);
  });
}

test('publisher escapes branch metadata, preserves history, and rejects traversal and symlinks', () => {
  const sourceDir = path.join(workspace, 'publisher-source');
  const siteDir = path.join(workspace, 'publisher-site');
  for (const lane of ['browser', 'cache-upgrade']) {
    const directory = path.join(sourceDir, lane);
    fs.mkdirSync(path.join(directory, 'presentation'), { recursive: true });
    fs.mkdirSync(path.join(directory, 'js'));
    fs.writeFileSync(path.join(directory, 'index.html'), '<html><head></head><body><div id="odhin-feature-summary">Tests</div><script id="core-lib-report-ui" src="./presentation/report.js"></script></body></html>');
    for (const asset of ['presentation/report.css', 'presentation/report.js', 'presentation/feature.css', 'js/chartjs.js']) fs.writeFileSync(path.join(directory, asset), 'asset');
  }
  const options = { sourceDir, siteDir, rawBranch: 'feature/<script>alert(1)</script>', runKey: '100-attempt-1', runId: '100', runAttempt: '1', sha: 'abc123', runUrl: 'https://github.com/hmcts/rpx-xui-core-lib/actions/runs/100' };
  const result = publishReport(options);
  const sourceIndex = path.join(sourceDir, 'browser/index.html');
  const completeHtml = fs.readFileSync(sourceIndex, 'utf8');
  fs.writeFileSync(sourceIndex, completeHtml.replace('<script id="core-lib-report-ui" src="./presentation/report.js"></script>', ''));
  assert.throws(() => validateSource(sourceDir), /Incomplete browser/);
  fs.writeFileSync(sourceIndex, completeHtml);
  const runDir = path.join(siteDir, result.runUrlPath);
  const runHtml = fs.readFileSync(path.join(runDir, 'index.html'), 'utf8');
  assert.ok(runHtml.includes('&lt;script&gt;'));
  assert.ok(!runHtml.includes('<script>'));
  assert.notEqual(slugifyBranch('feature/a'), slugifyBranch('feature-a'));
  assert.notEqual(slugifyBranch('feature/a'), slugifyBranch('feature/A'));
  for (const lane of ['browser', 'cache-upgrade']) {
    const file = path.join(runDir, lane, 'index.html');
    const html = fs.readFileSync(file, 'utf8');
    for (const target of html.matchAll(/(?:href|src)="([^"#]+)"/g)) assert.ok(fs.existsSync(path.resolve(path.dirname(file), target[1])), target[1]);
  }
  assert.deepEqual(publishReport(options), result, 'identical replay can retry Pages deployment');
  fs.appendFileSync(path.join(sourceDir, 'browser/presentation/report.css'), 'changed');
  assert.throws(() => publishReport(options), /must not be overwritten/);
  publishReport({ ...options, runId: '101', runKey: '101-attempt-1' });
  const branchHtml = fs.readFileSync(path.join(siteDir, result.branchUrlPath, 'index.html'), 'utf8');
  assert.ok(branchHtml.indexOf('101-attempt-1') < branchHtml.indexOf('100-attempt-1'));
  assert.throws(() => publishReport({ ...options, runKey: '../escape' }), /Invalid run identifier/);
  assert.throws(() => publishReport({ ...options, runUrl: 'javascript:alert(1)' }), /HTTPS/);
  const cleanSourceDir = path.join(workspace, 'publisher-clean-source');
  fs.cpSync(sourceDir, cleanSourceDir, { recursive: true });
  fs.symlinkSync(siteDir, path.join(sourceDir, 'linked-site'));
  assert.throws(() => validateSource(sourceDir), /symbolic links/);
  assert.throws(() => publishReport({ ...options, sourceDir: cleanSourceDir, siteDir: sourceDir, runKey: '102-attempt-1', runId: '102' }), /symbolic links/);
});

test('publisher retries incomplete index creation after a run is archived', () => {
  const sourceDir = path.join(workspace, 'retry-source');
  const siteDir = path.join(workspace, 'retry-site');
  const browser = path.join(sourceDir, 'browser');
  fs.mkdirSync(path.join(browser, 'presentation'), { recursive: true });
  fs.mkdirSync(path.join(browser, 'js'));
  fs.writeFileSync(path.join(browser, 'index.html'), '<html><body><div id="odhin-feature-summary"></div><script id="core-lib-report-ui" src="./presentation/report.js"></script></body></html>');
  for (const asset of ['presentation/report.css', 'presentation/report.js', 'presentation/feature.css', 'js/chartjs.js']) fs.writeFileSync(path.join(browser, asset), 'asset');
  const options = { sourceDir, siteDir, rawBranch: 'master', runKey: '1-attempt-1', runId: '1', runAttempt: '1', sha: 'abc', runUrl: 'https://github.com/hmcts/rpx-xui-core-lib/actions/runs/1' };
  const invalidRun = path.join(siteDir, 'reports/master/runs/0-attempt-1');
  fs.mkdirSync(invalidRun, { recursive: true });
  fs.writeFileSync(path.join(invalidRun, 'odhin-run.json'), '{');
  assert.throws(() => publishReport(options), SyntaxError);
  assert.ok(fs.existsSync(path.join(siteDir, 'reports/master/runs/1-attempt-1/odhin-run.json')));
  fs.rmSync(invalidRun, { recursive: true });
  const result = publishReport(options);
  assert.match(fs.readFileSync(path.join(siteDir, result.branchUrlPath, 'index.html'), 'utf8'), /1-attempt-1/);
  assert.match(fs.readFileSync(path.join(siteDir, 'index.html'), 'utf8'), /reports\/master/);
});

function makePublisherSource(sourceDir, body = 'report') {
  const browser = path.join(sourceDir, 'browser');
  fs.mkdirSync(path.join(browser, 'presentation'), { recursive: true });
  fs.mkdirSync(path.join(browser, 'js'));
  fs.writeFileSync(path.join(browser, 'index.html'), `<html><head></head><body><div id="odhin-feature-summary">Tests</div><script id="core-lib-report-ui" src="./presentation/report.js"></script><p>${body}</p></body></html>`);
  for (const asset of ['presentation/report.css', 'presentation/report.js', 'presentation/feature.css', 'js/chartjs.js']) fs.writeFileSync(path.join(browser, asset), 'asset');
}

function archiveFixtureRun(archiveDir, id, body = `run ${id}`) {
  const sourceDir = path.join(workspace, `publisher-source-${id}`);
  makePublisherSource(sourceDir, body);
  return publishReport({ sourceDir, siteDir: archiveDir, rawBranch: 'master', runKey: `${id}-attempt-1`, runId: String(id), runAttempt: '1', sha: `sha-${id}`, runUrl: `https://github.com/hmcts/rpx-xui-core-lib/actions/runs/${id}/attempts/1` });
}

test('bounded Pages snapshot keeps the newest reports complete and older saved URLs as archive landings', () => {
  const archiveDir = path.join(workspace, 'bounded-pages-archive');
  archiveFixtureRun(archiveDir, 1);
  archiveFixtureRun(archiveDir, 2);
  archiveFixtureRun(archiveDir, 3);
  const pagesDir = path.join(workspace, 'bounded-pages-site');

  const result = stagePagesSnapshot({ archiveDir, pagesDir, repositoryUrl: 'https://github.com/hmcts/rpx-xui-core-lib', maxRuns: 2, maxBytes: 20_000 });

  assert.equal(result.includedRuns, 2);
  assert.ok(result.bytes <= 20_000);
  const newest = path.join(pagesDir, 'reports/master/runs/3-attempt-1');
  const older = path.join(pagesDir, 'reports/master/runs/1-attempt-1');
  assert.ok(fs.existsSync(path.join(newest, 'browser/presentation/report.js')));
  assert.match(fs.readFileSync(path.join(older, 'index.html'), 'utf8'), /full report is retained in the immutable <code>odhin-reports<\/code> archive/i);
  assert.match(fs.readFileSync(path.join(older, 'index.html'), 'utf8'), /actions\/runs\/1\/attempts\/1/);
  assert.match(fs.readFileSync(path.join(older, 'browser/index.html'), 'utf8'), /Browse archived report files/);
  assert.ok(!fs.existsSync(path.join(older, 'browser/presentation/report.js')));
  assert.ok(fs.existsSync(path.join(archiveDir, 'reports/master/runs/1-attempt-1/browser/presentation/report.js')),
    'trimming Pages must not prune the immutable report archive');
  const branchIndex = fs.readFileSync(path.join(pagesDir, 'reports/master/index.html'), 'utf8');
  assert.ok(branchIndex.indexOf('3-attempt-1') < branchIndex.indexOf('2-attempt-1'));
  assert.doesNotMatch(branchIndex, /1-attempt-1/);
});

test('Pages size limit fails closed when the newest complete report cannot fit', () => {
  const archiveDir = path.join(workspace, 'oversized-pages-archive');
  archiveFixtureRun(archiveDir, 9, 'x'.repeat(100_000));
  const pagesDir = path.join(workspace, 'oversized-pages-site');
  fs.mkdirSync(pagesDir);
  fs.writeFileSync(path.join(pagesDir, 'preserved.html'), 'current deployment');

  assert.throws(() => stagePagesSnapshot({ archiveDir, pagesDir, repositoryUrl: 'https://github.com/hmcts/rpx-xui-core-lib', maxRuns: 20, maxBytes: 10_000 }), /newest complete report.*budget/i);
  assert.equal(fs.readFileSync(path.join(pagesDir, 'preserved.html'), 'utf8'), 'current deployment');
});

test('Pages snapshot rejects symlinks in the immutable report archive', () => {
  const archiveDir = path.join(workspace, 'symlink-pages-archive');
  archiveFixtureRun(archiveDir, 10);
  fs.symlinkSync(path.join(archiveDir, 'reports/master/runs/10-attempt-1/browser/index.html'), path.join(archiveDir, 'reports/master/runs/10-attempt-1/browser/linked-index.html'));

  assert.throws(() => stagePagesSnapshot({ archiveDir, pagesDir: path.join(workspace, 'symlink-pages-site'), repositoryUrl: 'https://github.com/hmcts/rpx-xui-core-lib' }), /symbolic links/);
});

test('attachment names cannot escape the report directory', { timeout: 60_000 }, () => {
  const fixture = path.join(workspace, 'attachment-paths');
  const output = path.join(fixture, 'report');
  fs.mkdirSync(path.join(fixture, 'tests/browser'), { recursive: true });
  const image = path.join(fixture, 'source.png');
  const trace = path.join(fixture, 'source.zip');
  fs.writeFileSync(image, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aN9kAAAAASUVORK5CYII=', 'base64'));
  fs.writeFileSync(trace, 'controlled trace');
  fs.writeFileSync(path.join(fixture, 'tests/browser/attachment.spec.cjs'), `const {test} = require(${JSON.stringify(require.resolve('@playwright/test'))});
test('attachment path', async ({}, info) => {
  await info.attach('../../../escaped', {body: Buffer.from('controlled'), contentType: 'image/png'});
  await info.attach(${JSON.stringify('..\\..\\escaped-back')}, {body: Buffer.from('controlled-back'), contentType: 'image/png'});
  await info.attach('ordinary name', {body: Buffer.from('normal'), contentType: 'image/png'});
  await info.attach('screenshot', {path: ${JSON.stringify(image)}, contentType: 'image/png'});
  for (const kind of ['expected', 'actual', 'diff']) await info.attach('../../../comparison-' + kind + '.png', {path: ${JSON.stringify(image)}, contentType: 'image/png'});
  await info.attach('trace', {path: ${JSON.stringify(trace)}, contentType: 'application/zip'});
});`);
  fs.writeFileSync(path.join(fixture, 'tests/browser/playwright.config.mjs'), `export default {testDir: ${JSON.stringify(path.join(fixture, 'tests'))}, outputDir: ${JSON.stringify(path.join(fixture, 'artifacts'))}, reporter: [[${JSON.stringify(path.join(__dirname, 'odhin-adaptive.reporter.cjs'))}, {outputFolder: ${JSON.stringify(output)}, indexFilename: 'index.html', lightweight: false, testOutput: false}]]};`);
  const result = spawnSync(process.execPath, [path.join(root, 'node_modules/@playwright/test/cli.js'), 'test', '-c', path.join(fixture, 'tests/browser/playwright.config.mjs')], { cwd: root, encoding: 'utf8', timeout: 40_000 });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(fs.existsSync(path.join(fixture, 'escaped.png')), false);
  assert.equal(fs.existsSync(path.join(fixture, 'escaped-back.png')), false);
  const files = fs.readdirSync(path.join(output, 'screenshots'), { recursive: true }).map(String);
  assert.ok(files.some(file => file.endsWith('.._.._.._escaped.png')));
  assert.ok(files.some(file => file.endsWith('.._.._escaped-back.png')));
  assert.ok(files.some(file => file.endsWith('ordinary name.png')));
  for (const kind of ['expected', 'actual', 'diff']) assert.ok(files.some(file => file.endsWith('.._.._.._comparison-' + kind + '.png')));
  assert.ok(fs.readdirSync(path.join(output, 'traces'), { recursive: true }).map(String).some(file => file.endsWith('trace.zip')));
  const Help = require('odhin-reports-playwright/lib/help').default;
  const helper = Reflect.construct(Help, [{ embedAttachments: false, outputFolder: output }]);
  assert.throws(() => helper.base64ToFile(Buffer.from('controlled').toString('base64'), path.join(fixture, 'outside.png')), /escapes the report directory/);
  assert.equal(fs.existsSync(path.join(fixture, 'outside.png')), false);
  const outside = path.join(fixture, 'outside-directory');
  fs.mkdirSync(outside);
  fs.symlinkSync(outside, path.join(output, 'linked'));
  assert.throws(() => helper.base64ToFile(Buffer.from('controlled').toString('base64'), path.join(output, 'linked', 'escaped.png')), /symbolic link/);
  assert.equal(fs.existsSync(path.join(outside, 'escaped.png')), false);
  fs.unlinkSync(path.join(output, 'linked'));
  fs.symlinkSync(path.join(outside, 'escaped-file.png'), path.join(output, 'linked-file.png'));
  assert.throws(() => helper.base64ToFile(Buffer.from('controlled').toString('base64'), path.join(output, 'linked-file.png')), /symbolic link/);
  assert.equal(fs.existsSync(path.join(outside, 'escaped-file.png')), false);
  const payload = Buffer.from('first').toString('base64');
  assert.equal(helper.base64ToFile(payload, path.join(output, 'collisions', 'a.b.png')), 'a.b.png');
  assert.equal(helper.base64ToFile(Buffer.from('second').toString('base64'), path.join(output, 'collisions', 'a.b.png')), 'a.b_1.png');
  assert.equal(fs.readFileSync(path.join(output, 'collisions', 'a.b.png'), 'utf8'), 'first');
  assert.equal(fs.readFileSync(path.join(output, 'collisions', 'a.b_1.png'), 'utf8'), 'second');
});

test('steps without source locations escape metadata and preserve literal text', () => {
  const Help = require('odhin-reports-playwright/lib/help').default;
  const { parse } = require('node-html-parser');
  const helper = Reflect.construct(Help, [{}]);
  const html = helper.printStep('fixture', 0, { title: hostileText, duration: 0, steps: [] }, 10);
  const parsed = parse(html);
  assert.equal(parsed.querySelector('#report-injected'), null);
  assert.ok(parsed.textContent.includes(hostileText));
});

test('nested step disclosures have unique targets and expand independently', { timeout: 60_000 }, async () => {
  const Help = require('odhin-reports-playwright/lib/help').default;
  const helper = Reflect.construct(Help, [{}]);
  const roots = Array.from({ length: 9 }, (_, index) => ({ title: `root ${index}`, duration: 0, steps: [] }));
  roots[4] = { title: 'root four', duration: 0, steps: Array.from({ length: 5 }, (_, index) => ({ title: `four child ${index}`, duration: 0, steps: [] })) };
  roots[4].steps[4] = { title: 'collision alpha', duration: 0, steps: [{ title: 'alpha detail', duration: 0, steps: [] }] };
  roots[8] = { title: 'root eight', duration: 0, steps: [{ title: 'collision beta', duration: 0, steps: [{ title: 'beta detail', duration: 0, steps: [] }] }] };
  const markup = roots.map((step, index) => helper.printStep('fixture', index, step, 10)).join('');
  const parsedMarkup = parse(markup);
  const generatedIds = parsedMarkup.querySelectorAll('[id]').map((element) => element.getAttribute('id'));
  assert.equal(new Set(generatedIds).size, generatedIds.length, 'all generated step and accordion IDs must be unique');
  const alphaControl = parsedMarkup.querySelectorAll('button[aria-controls]').find((button) => button.text.includes('collision alpha'));
  const betaControl = parsedMarkup.querySelectorAll('button[aria-controls]').find((button) => button.text.includes('collision beta'));
  assert.ok(alphaControl && betaControl);
  assert.notEqual(alphaControl.getAttribute('aria-controls'), betaControl.getAttribute('aria-controls'), 'different nested paths must have different disclosure IDs');
  const bootstrap = fs.readFileSync(path.join(path.dirname(require.resolve('odhin-reports-playwright/lib/help')), 'html/assets/js/bootstrap.min.js'), 'utf8');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const traceDirectory = path.join(root, 'test-results/reporter-failure-traces');
    const tracePath = path.join(traceDirectory, `nested-step-disclosures-failure-${randomUUID()}.zip`);
    fs.mkdirSync(traceDirectory, { recursive: true });
    await page.context().tracing.start({ screenshots: true, snapshots: true, sources: true });
    try {
      await page.setContent(`<style>.collapse:not(.show){display:none}.collapsing{height:0;overflow:hidden}</style>${markup}<script>${bootstrap}</script>`);
      await page.getByRole('button', { name: /root four/ }).click();
      await page.getByRole('button', { name: /root eight/ }).click();
      const alpha = page.getByRole('button', { name: /collision alpha/ });
      const beta = page.getByRole('button', { name: /collision beta/ });
      const alphaTarget = await alpha.getAttribute('aria-controls');
      const betaTarget = await beta.getAttribute('aria-controls');
      assert.ok(alphaTarget && betaTarget);
      assert.equal(await page.locator(`#${alphaTarget}`).count(), 1, 'alpha aria-controls resolves to one panel');
      assert.equal(await page.locator(`#${betaTarget}`).count(), 1, 'beta aria-controls resolves to one panel');
      assert.match(await page.locator(`#${alphaTarget}`).innerText(), /alpha detail/);
      assert.match(await page.locator(`#${betaTarget}`).innerText(), /beta detail/);
      await alpha.click();
      await page.waitForFunction((id) => document.getElementById(id)?.classList.contains('show'), alphaTarget);
      assert.equal(await page.locator(`#${betaTarget}`).evaluate((element) => element.classList.contains('show')), false, 'opening alpha leaves beta closed');
      await beta.click();
      await page.waitForFunction((id) => document.getElementById(id)?.classList.contains('show'), betaTarget);
      assert.equal(await page.locator(`#${alphaTarget}`).evaluate((element) => element.classList.contains('show')), true, 'opening beta leaves alpha open');
      await alpha.click();
      await page.waitForFunction((id) => !document.getElementById(id)?.classList.contains('show'), alphaTarget);
      assert.equal(await page.locator(`#${betaTarget}`).evaluate((element) => element.classList.contains('show')), true, 'closing alpha leaves beta open');
      await page.context().tracing.stop();
    } catch (error) {
      await page.context().tracing.stop({ path: tracePath });
      console.error(`Nested step disclosure trace: ${tracePath}`);
      throw error;
    }
  } finally {
    await browser.close();
  }
});

test('comparison attachment filenames remain text and cannot create event handlers', () => {
  const Help = require('odhin-reports-playwright/lib/help').default;
  const { parse } = require('node-html-parser');
  const image = path.join(workspace, 'comparison.png');
  fs.writeFileSync(image, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aN9kAAAAASUVORK5CYII=', 'base64'));
  const helper = Reflect.construct(Help, [{ embedAttachments: false, outputFolder: path.join(workspace, 'comparison-output') }]);
  const attachments = ['expected', 'actual', 'diff'].map(kind => ({ path: image, contentType: 'image/png', name: `image-${kind}." onerror="globalThis.__reportInjected=true` }));
  const html = helper.printScreenshotComparison('fixture', ...attachments);
  const parsed = parse(html);
  assert.equal(parsed.querySelectorAll('[onerror]').length, 0);
  assert.equal(parsed.querySelectorAll('a[download]').length, 3);
  assert.ok(parsed.textContent.includes('onerror="globalThis.__reportInjected=true'));
});

test('reporter configuration preserves native evidence and rejects unknown reporters', async () => {
  const { reporters } = await import('./config.mjs');
  const previous = process.env.PLAYWRIGHT_REPORTERS;
  try {
    delete process.env.PLAYWRIGHT_REPORTERS;
    const descriptions = reporters('browser');
    for (const name of ['html', 'junit', 'json']) assert.ok(descriptions.some(description => description[0] === name));
    assert.ok(descriptions.some(description => description[0].endsWith('odhin-adaptive.reporter.cjs')));
    process.env.PLAYWRIGHT_REPORTERS = 'not-a-reporter';
    assert.throws(() => reporters('browser'), /Unsupported Playwright reporter/);
  } finally {
    if (previous === undefined) delete process.env.PLAYWRIGHT_REPORTERS;
    else process.env.PLAYWRIGHT_REPORTERS = previous;
  }
});

test('vendored reporter is reproducible and unsupported modes cannot load removed tooling', () => {
  const archive = path.join(root, '.yarn/patches/odhin-reports-playwright-1.1.8-core.tgz');
  const tools = path.join(workspace, 'untrusted-tools');
  fs.mkdirSync(tools);
  fs.writeFileSync(path.join(tools, 'git'), '#!/bin/sh\nexit 73\n', { mode: 0o755 });
  const verified = spawnSync('python3', [path.join(__dirname, 'vendor-odhin.py'), '--verify', archive], {
    encoding: 'utf8', timeout: 30_000, env: { ...process.env, PATH: `${tools}${path.delimiter}${process.env.PATH}` },
  });
  assert.equal(verified.status, 0, verified.stdout + verified.stderr);
  const manifest = require('odhin-reports-playwright/package.json');
  assert.deepEqual(Object.keys(manifest.dependencies).sort(), ['ansi-to-html', 'fs-extra', 'lodash', 'picocolors']);
  for (const option of ['startServer', 'embedAssets', 'embedAttachments']) {
    assert.throws(() => Reflect.construct(OdhinReporter, [{ [option]: true }]), /Core Odhín does not support/);
    assert.throws(() => new AdaptiveReporter({ [option]: true }), /Core Odhín does not support/);
  }
  for (const removed of ['axios', 'html-minifier', 'static-server', 'node-html-to-image', 'puppeteer', 'portfinder']) {
    assert.throws(() => require.resolve(removed, { paths: [path.dirname(require.resolve('odhin-reports-playwright'))] }), { code: 'MODULE_NOT_FOUND' });
  }
});
