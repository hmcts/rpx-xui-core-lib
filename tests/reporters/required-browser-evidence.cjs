const identity = require('../../scripts/browser-contract-identity.cjs');
const { createHash, randomUUID } = require('node:crypto');

const statuses = ['passed', 'failed', 'skipped', 'missing', 'duplicate'];
const escapeHtml = (value) => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');

function snapshotInventory(inventory, config) {
  const context = identity.browserContext(config, 'browser');
  if (!Array.isArray(inventory) || !inventory.length) throw new Error('Required browser inventory is missing');
  const copy = JSON.parse(JSON.stringify(inventory));
  const seen = new Set();
  for (const item of copy) {
    if (!item || typeof item.projectName !== 'string' || !item.projectName || typeof item.title !== 'string' || !item.title || !/^[a-z][a-z0-9-]*$/.test(item.feature ?? '')) throw new Error('Invalid required browser inventory entry');
    identity.expectedBrowserFile(item.file);
    const key = JSON.stringify([item.projectName, item.title]);
    if (seen.has(key)) throw new Error('Duplicate required browser inventory entry');
    seen.add(key);
  }
  return { inventory: copy, context, runId: randomUUID(), inventoryHash: createHash('sha256').update(JSON.stringify(copy)).digest('hex') };
}

function summarize(snapshot, suite) {
  if (!suite || typeof suite.allTests !== 'function') throw new Error('Browser suite is unavailable');
  const byKey = new Map();
  for (const test of suite.allTests()) {
    const project = test.parent?.project?.()?.name;
    if (typeof project !== 'string' || typeof test.title !== 'string' || !Array.isArray(test.results) || typeof test.outcome !== 'function') throw new Error('Malformed browser test result');
    const file = identity.reporterFile(test.location?.file, snapshot.context);
    const key = JSON.stringify([project, test.title]);
    const entries = byKey.get(key) ?? [];
    entries.push({ test, file });
    byKey.set(key, entries);
  }
  const grouped = new Map();
  for (const item of snapshot.inventory) {
    if (!grouped.has(item.feature)) grouped.set(item.feature, Object.fromEntries(statuses.map(status => [status, 0])));
    const matches = byKey.get(JSON.stringify([item.projectName, item.title])) ?? [];
    let status = 'missing';
    if (matches.length > 1) status = 'duplicate';
    else if (matches.length === 1 && matches[0].file === item.file && matches[0].test.results.length) {
      const test = matches[0].test;
      status = test.expectedStatus === 'passed' && test.outcome() === 'expected' && test.results.length === 1 && test.results[0].status === 'passed' ? 'passed'
        : (test.expectedStatus === 'skipped' || test.outcome() === 'skipped') && test.results.every(result => result.status === 'skipped') ? 'skipped' : 'failed';
    }
    grouped.get(item.feature)[status]++;
  }
  return grouped;
}

function render(snapshot, suite, unavailable) {
  const summary = unavailable ? null : summarize(snapshot, suite);
  const rows = summary ? [...summary].sort(([a], [b]) => a.localeCompare(b)).map(([feature, counts]) => `<tr><th scope="row">${escapeHtml(feature)}</th>${statuses.map(status => `<td>${counts[status]}</td>`).join('')}</tr>`).join('') : '';
  return `<section id="required-browser-evidence" class="required-browser-evidence-card odhin-thin-border dashboard-block" aria-labelledby="required-browser-evidence-title"><header class="info-box-header"><h2 id="required-browser-evidence-title">Required browser-contract evidence</h2></header><div class="required-browser-evidence-content"><p class="required-browser-evidence-description">Same reporter run; browser required contracts only. Other tests, non-required failures, other test layers and unlisted features are excluded. This diagnostic is not the acceptance gate.</p><p class="required-browser-evidence-run">Run <code>${escapeHtml(snapshot.runId)}</code> · inventory SHA-256 <code>${escapeHtml(snapshot.inventoryHash)}</code>. Correlation does not authenticate evidence.</p>${summary ? `<div class="table-responsive required-browser-evidence-scroll" role="region" aria-label="Required browser-contract outcomes by feature" tabindex="0"><table class="table table-sm table-hover"><thead><tr><th scope="col">Feature</th>${statuses.map(status => `<th scope="col">${escapeHtml(status)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="required-browser-evidence-unavailable">Summary unavailable because reporting or a global browser error occurred.</p>'}</div></section>`;
}

module.exports = { snapshotInventory, summarize, render };
