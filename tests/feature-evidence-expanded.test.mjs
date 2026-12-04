import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'node-html-parser';
import { validateMapping, renderMatrix } from '../scripts/feature-evidence-matrix.mjs';
const inventory = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
const mapping = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
const copy = value => structuredClone(value);
test('every current required contract is explicitly mapped once', () => validateMapping(inventory, mapping));
test('missing mapping fails closed', () => { const m = copy(mapping); Object.values(m.features[0].contracts)[0].pop(); assert.throws(() => validateMapping(inventory, m), /Missing|Invalid/); });
test('duplicate mapping fails closed', () => { const m = copy(mapping); const ids = Object.values(m.features[0].contracts)[0]; ids.push(ids[0]); assert.throws(() => validateMapping(inventory, m), /Duplicate or ambiguous/); });
test('unknown contract fails closed', () => { const m = copy(mapping); Object.values(m.features[0].contracts)[0][0] = 'unknown'; assert.throws(() => validateMapping(inventory, m), /Unknown/); });
test('a newly required contract fails closed until reviewed', () => { const value = copy(inventory); value.unit.required.push('new contract'); assert.throws(() => validateMapping(value, mapping), /Missing/); });
test('unavailable evidence makes no passing or coverage claim', () => { const html = renderMatrix('unavailable', mapping, {}, inventory); assert.match(html, /not coverage or a complete feature inventory/); assert.match(html, /unclassified/); assert.match(html, /unavailable|incomplete/i); assert.doesNotMatch(html, /required cases passed/); });

test('rendered filter rows show verified counts and the consumer adoption gate', () => {
  const html = parse(renderMatrix('verified', mapping, {}, inventory));
  const lanes = html.querySelectorAll('thead th').slice(1).map(cell => cell.text);
  const expected = {
    'Filter state': { unit: 16, package: 2 },
    'Filter renderers': { unit: 9, browser: 6, package: 3 },
    'Capitalize pipe': { unit: 1, package: 1 },
    'Generic Filter': { unit: 15, browser: 6, package: 3 },
    'Generic Filter accessibility': { browser: 2 },
  };
  for (const [name, counts] of Object.entries(expected)) {
    const row = html.querySelectorAll('tbody tr').find(candidate => candidate.querySelector('th')?.text === name);
    assert.ok(row, name);
    assert.deepEqual(row.querySelectorAll('td').map(cell => cell.text),
      lanes.map(lane => counts[lane] ? `${counts[lane]} required cases passed` : 'Not mapped'), name);
  }
  assert.match(html.text, /Filter state and Generic Filter have Core-only evidence/);
  assert.match(html.text, /Each consuming application still needs to validate token identity, owner-hash delivery, storage lifecycle and its cutover/);
});

test('rendered feature report separates inherited find-person gaps from passing behavior', () => {
  const html = parse(renderMatrix('verified', mapping, {}, inventory));
  const gapRow = html.querySelectorAll('tr').find(row => row.querySelector('th')?.text === 'Find person known identity, direct-call and accessibility gap detection');
  const behaviorRow = html.querySelectorAll('tr').find(row => row.querySelector('th')?.text === 'Find person');
  assert.ok(gapRow);
  assert.ok(behaviorRow);
  assert.match(gapRow.text, /4 required cases passed/);
  assert.match(gapRow.text, /1 required cases passed/);
  assert.match(html.text, /Selection cancels pending and active lookups\./);
  assert.match(html.text, /Default instances receive distinct input, hint and error IDs\./);
  assert.match(html.text, /Caller-supplied idValue values must be unique; consumer-owned focus links need an explicit stable idValue because generated defaults can change after component recreation\./);
  assert.match(html.text, /The accessible name uses a translated phrase with an English fallback/);
  assert.doesNotMatch(html.text, /Instances sharing a default or identical idValue still have duplicate input, hint and error IDs/);
  assert.match(html.text, /pending names include an English translation-in-progress marker/);
  assert.match(html.text, /Multiple instances sharing one parent FormGroup still share a control and can issue duplicate lookups/);
  assert.match(html.text, /Hint and error DOM IDs are scoped to the component's effective ID, so external references require cutover verification/);
});

test('rendered lookup report exposes inherited accessibility and cache limitations', () => {
  const html = parse(renderMatrix('verified', mapping, {}, inventory));
  const gapRow = html.querySelectorAll('tr').find(row => row.querySelector('th')?.text === 'Task-name accessibility and work-type known gap');
  assert.ok(gapRow);
  assert.match(html.text, /Task and work-type lookup default IDs can collide/);
  assert.match(html.text, /task-name hint and error IDs are scoped when consumers provide distinct idValue values/);
  assert.match(html.text, /bypass cache without writing until picker recreation/);
  assert.match(html.text, /Real consumer dependency injection, Welsh error copy and assistive-technology acceptance remain unverified/);
});

test('all migrated Node server cases have named feature groups', () => {
  assert.equal(inventory.nodeServerUnit.required.length, 245);
  assert.equal(mapping.suiteGroups.filter(group => group.lane === 'nodeServerUnit').length, 10);
  const html = renderMatrix('verified', mapping, {}, inventory);
  for (const feature of ['Node logger namespaces', 'Node HTTP session middleware', 'Node content security policy', 'Node authentication strategy', 'Node login handler failure completion', 'Node OIDC authentication', 'Node token refresh integration',
    'Node OAuth2 authentication', 'Node service authentication', 'Node application middleware', 'Node file sessions', 'Node Redis sessions', 'Node outbound HTTP']) {
    assert.ok(html.includes(feature));
  }
  assert.match(html, /<th scope="col">nodeServerUnit<\/th>/);
  assert.match(html, /61 required cases passed/);
  assert.match(html, /21 required cases passed/);
  const auth = parse(html).querySelectorAll('tbody tr').find(row => row.querySelector('th')?.text === 'Node authentication strategy');
  assert.match(auth.text, /27 required cases passed/);
});


test('legacy behavior dispositions reference real Core contracts and retain pending acceptance', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  assert.equal(ledger.schemaVersion, 1);
  assert.equal(ledger.scope.complete, false, 'This tranche must not claim complete legacy test parity');
  assert.deepEqual(Object.keys(ledger.sources).sort(), ['common', 'node', 'toolkit', 'translation']);
  const contractKey = (lane, id) => JSON.stringify([lane, typeof id === 'string' ? id : [id.projectName, id.title]]);
  const ids = new Set();
  const families = new Set();
  for (const [family, source] of Object.entries(ledger.sources)) {
    assert.match(source.repository, /^https:\/\/github\.com\/hmcts\//, family);
    assert.match(source.revision, /^[a-f0-9]{40}$/, family);
  }
  for (const group of ledger.groups) {
    assert.ok(group.id && !ids.has(group.id), 'Missing or duplicate behavior group');
    ids.add(group.id);
    assert.ok(Object.hasOwn(ledger.sources, group.family), group.id);
    families.add(group.family);
    for (const field of ['contract', 'rationale']) assert.ok(group[field]?.trim(), `${group.id}: ${field}`);
    assert.ok(group.legacy.length && group.entryPoints.length, group.id);
    for (const legacy of group.legacy) {
      assert.ok(legacy.path && legacy.runner && legacy.scenarios.length, `${group.id}: legacy intent`);
    }
    assert.ok(['reuse', 'redesign', 'reference', 'retire'].includes(group.disposition), group.id);
    const refs = new Set();
    for (const ref of group.core) {
      const key = contractKey(ref.lane, ref.id);
      assert.ok(!refs.has(key), `${group.id}: duplicate Core reference`);
      refs.add(key);
      assert.ok(inventory[ref.lane]?.required.some(id => contractKey(ref.lane, id) === key), `${group.id}: unknown Core contract ${key}`);
    }
    if (['reuse', 'redesign'].includes(group.disposition)) assert.ok(group.core.length, `${group.id}: replacement evidence`);
    assert.ok(group.owner.role && ['pending', 'approved'].includes(group.owner.acceptance), `${group.id}: owner acceptance`);
    if (group.owner.acceptance === 'approved') assert.ok(group.owner.reference, `${group.id}: approval record`);
    assert.equal(group.consumerAcceptance, 'pending', `${group.id}: no real-consumer acceptance claimed`);
    assert.ok(Array.isArray(group.gaps), group.id);
    if (!group.core.length || group.disposition === 'retire') assert.ok(group.gaps.length || group.owner.acceptance === 'approved', `${group.id}: unresolved disposition`);
  }
  assert.deepEqual([...families].sort(), Object.keys(ledger.sources).sort());
});
