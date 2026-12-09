import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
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

test('CommonLib address source crosswalk maps only observed public journeys and retains fixture gaps', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'common-address-public-journey-partial');
  const expected = [
    ['projects/exui-common-lib/src/lib/components/write-address/write-address.component.spec.ts', 'cc4818707669545514b0ffad38a0a60b407386039232a5f2eb75904769e51c8e', 11],
    ['projects/exui-common-lib/src/lib/components/write-address-inputs/write-address-inputs.component.spec.ts', 'db127c4bf814f80ccb7a6a3623896c9f32ddee93ae8875e765dd06560db19fbf', 2],
    ['projects/exui-common-lib/src/lib/services/address/address.service.spec.ts', 'a47660f8808a8fe5cc5d1ff951fbbb3482a55f53754e92a72782c9bf47f02fa9', 9],
  ];
  for (const [path, sha256, active] of expected) {
    const record = ledger.sources.common.testFiles.find(item => item.path === path);
    const legacy = group?.legacy.find(item => item.path === path);
    assert.equal(record?.sourceSpecSha256, sha256, String(path));
    assert.deepEqual(record?.caseInventory, { active, skipped: 0 }, String(path));
    assert.equal(record?.disposition, 'mapped', `${path}: partial mapping is explicit`);
    assert.equal(legacy?.sourceSpecSha256, sha256, String(path));
    assert.equal(legacy?.caseInventory?.active, active, String(path));
  }
  const coreHas = title => group?.core.some(ref => ref.id === title || ref.id.title === title);
  assert.ok(coreHas('address lookup uses the external endpoint and writes the selected public model'));
  assert.ok(coreHas('blank postcode shows an error without issuing a lookup'));
  assert.ok(coreHas('manual international entry updates the form and switches country and postcode fields'));
  assert.ok(group?.gaps.some(gap => /20-result fixture count/.test(gap)));
  assert.ok(group?.gaps.some(gap => /capitalization assertion is defective/.test(gap)));
  assert.ok(group?.gaps.some(gap => /errorsPresent/.test(gap)));
  assert.ok(group?.gaps.some(gap => /source file is only partially mapped/.test(gap)));
});

test('rendered filter rows show verified counts and the consumer adoption gate', () => {
  const html = parse(renderMatrix('verified', mapping, {}, inventory));
  const lanes = html.querySelectorAll('thead th').slice(1).map(cell => cell.text);
  const expected = {
    'Filter state': { unit: 16, package: 2 },
    'Filter renderers': { unit: 10, browser: 13, package: 3 },
    'Capitalize pipe': { unit: 1, package: 1 },
    'Generic Filter': { unit: 17, browser: 7, package: 3 },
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
  assert.equal(inventory.nodeServerUnit.required.length, 252);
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
  assert.match(auth.text, /30 required cases passed/);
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

test('the pinned Node-lib test-file inventory is mapped or explicitly retired', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const expectedFiles = [
    'src/auth/models/strategy.class.spec.ts',
    'src/auth/oauth2/models/XUIOAuth2Strategy.class.spec.ts',
    'src/auth/oauth2/models/oauth2.class.spec.ts',
    'src/auth/oidc/models/openid.class.spec.ts',
    'src/auth/s2s/s2s.class.spec.ts',
    'src/common/models/xuiNode.class.spec.ts',
    'src/common/util/arrayPatternMatch.spec.ts',
    'src/common/util/contentSecurityPolicy.spec.ts',
    'src/common/util/csp.spec.ts',
    'src/common/util/debug.logger.spec.ts',
    'src/common/util/hasKey.spec.ts',
    'src/common/util/sortArray.spec.ts',
    'src/common/util/stringPatternMatch.spec.ts',
    'src/common/util/userTimeout.spec.ts',
    'src/index.spec.ts',
    'src/session/models/fileSessionStore.class.spec.ts',
    'src/session/models/redisSessionStore.class.spec.ts',
  ];
  const records = ledger.sources.node.testFiles;
  assert.ok(Array.isArray(records), 'Node source inventory must be recorded');
  assert.deepEqual(records.map(record => record.path).sort(), expectedFiles.sort());

  const nodeGroups = ledger.groups.filter(group => group.family === 'node');
  const behaviorMapped = new Set(nodeGroups
    .filter(group => group.disposition !== 'retire')
    .flatMap(group => group.legacy.map(legacy => legacy.path)));
  const dispositions = new Map(nodeGroups.flatMap(group => group.legacy.map(legacy => [legacy.path, group.disposition])));
  for (const record of records) {
    if (record.disposition === 'mapped') assert.ok(behaviorMapped.has(record.path), `${record.path}: missing behavior group`);
    else {
      assert.equal(record.disposition, 'retired', `${record.path}: unsupported inventory disposition`);
      assert.ok(record.rationale?.trim(), `${record.path}: retirement rationale`);
      assert.equal(dispositions.get(record.path), 'retire', `${record.path}: retirement must have a ledger disposition`);
    }
  }
  for (const group of nodeGroups) {
    for (const legacy of group.legacy) assert.ok(records.some(record => record.path === legacy.path), `${legacy.path}: missing from pinned inventory`);
  }
});

test('the pinned Translation test-file inventory is mapped to Core scenarios', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const expectedFiles = [
    'playwright_tests/accessibility/translation-demo.a11y.spec.ts',
    'playwright_tests/smoke/translation-demo.spec.ts',
    'playwright_tests/smoke/translation-language.spec.ts',
    'projects/rpx-xui-translation/src/lib/helpers/match-case/match-case.helper.spec.ts',
    'projects/rpx-xui-translation/src/lib/helpers/replace-placeholders/replace-placeholders.helper.spec.ts',
    'projects/rpx-xui-translation/src/lib/rpx-translate.pipe.spec.ts',
    'projects/rpx-xui-translation/src/lib/rpx-translation.language.spec.ts',
    'projects/rpx-xui-translation/src/lib/rpx-translation.public-api.spec.ts',
    'projects/rpx-xui-translation/src/lib/rpx-translation.requests.spec.ts',
    'projects/rpx-xui-translation/src/lib/rpx-translation.service.spec.ts',
  ];
  const records = ledger.sources.translation.testFiles;
  assert.ok(Array.isArray(records), 'Translation source inventory must be recorded');
  assert.deepEqual(records.map(record => record.path).sort(), expectedFiles.sort());

  const groups = ledger.groups.filter(group => group.family === 'translation');
  const referenced = new Set(groups.flatMap(group => group.legacy.map(legacy => legacy.path)));
  for (const path of expectedFiles) assert.ok(referenced.has(path), `${path}: missing behavior group`);
  for (const group of groups) {
    for (const legacy of group.legacy) assert.ok(records.some(record => record.path === legacy.path), `${legacy.path}: missing from pinned inventory`);
  }
});

test('pinned Translation pipe and service cases link explicitly to required Core contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const crosswalks = [
    { id: 'translation-pipe-source-case-crosswalk', path: 'projects/rpx-xui-translation/src/lib/rpx-translate.pipe.spec.ts', count: 10 },
    { id: 'translation-service-source-case-crosswalk', path: 'projects/rpx-xui-translation/src/lib/rpx-translation.service.spec.ts', count: 26 },
  ];

  for (const { id, path, count } of crosswalks) {
    const group = ledger.groups.find(candidate => candidate.id === id);
    assert.ok(group, `${id}: explicit source case crosswalk`);
    const source = group.legacy.find(candidate => candidate.path === path);
    assert.ok(source, `${id}: pinned source file`);
    assert.equal(source.scenarios.length, count, `${id}: source case count`);
    assert.equal(source.caseMappings.length, count, `${id}: one Core mapping per source case`);
    assert.deepEqual(source.caseMappings.map(mapping => mapping.sourceScenario), source.scenarios, `${id}: mapping covers each source scenario exactly once in order`);
    assert.equal(new Set(source.caseMappings.map(mapping => mapping.sourceScenario)).size, count, `${id}: source scenarios are unique`);
    assert.ok(source.caseMappings.every(mapping => inventory.i18nUnit.required.includes(mapping.coreId)), `${id}: every mapped Core contract is required`);
    assert.deepEqual(new Set(group.core.map(contract => contract.id)), new Set(source.caseMappings.map(mapping => mapping.coreId)), `${id}: group Core inventory matches the case links`);
  }

  const service = ledger.groups.find(group => group.id === 'translation-service-source-case-crosswalk');
  const serviceSource = service.legacy[0];
  const divergences = serviceSource.caseMappings.filter(mapping => mapping.status === 'owner-gated-divergence');
  assert.deepEqual(divergences.map(mapping => mapping.sourceScenario), ['rejects null outside the string-only Yes/No input contract']);
  assert.equal(service.disposition, 'redesign');
  assert.ok(service.gaps.some(gap => gap.includes('Translation owner')));
});

test('the pinned CommonLib and Toolkit test-file inventories expose unmapped and supporting files', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const expected = {
    common: { count: 118, sha256: '9c59237e5db3ff5c249554794651dd8e8d871c9021146c07a92b274b83a2a53f' },
    toolkit: { count: 348, sha256: '1b1f27a82fdea31a42b2f1d3d847c188d7efaed320bc2fa0712e6dda24a2e075' },
  };

  for (const [family, contract] of Object.entries(expected)) {
    const records = ledger.sources[family].testFiles;
    assert.ok(Array.isArray(records), `${family} source inventory must be recorded`);
    const paths = records.map(record => record.path).sort();
    assert.equal(paths.length, contract.count, `${family} source file count`);
    assert.equal(new Set(paths).size, paths.length, `${family} inventory paths must be unique`);
    assert.equal(createHash('sha256').update(paths.join('\n')).digest('hex'), contract.sha256, `${family} inventory must match the pinned source tree`);

    const groups = ledger.groups.filter(group => group.family === family);
    const mapped = new Set(groups.flatMap(group => group.legacy.map(legacy => legacy.path)));
    const recordsByPath = new Map(records.map(record => [record.path, record]));
    for (const record of records) {
      if (record.disposition === 'mapped') assert.ok(mapped.has(record.path), `${family}/${record.path}: missing behavior group`);
      else if (record.disposition === 'unassessed') {
        assert.ok(record.rationale?.trim(), `${family}/${record.path}: explain why it remains unassessed`);
        assert.ok(!mapped.has(record.path), `${family}/${record.path}: mapped file cannot be marked unassessed`);
      } else {
        assert.equal(family, 'toolkit', `${family}/${record.path}: only reviewed supporting Toolkit specs may be outside behavior mapping`);
        assert.equal(record.disposition, 'supporting', `${family}/${record.path}: unsupported inventory disposition`);
        assert.ok(record.rationale?.trim(), `${family}/${record.path}: explain why it is supporting evidence`);
        assert.ok(!mapped.has(record.path), `${family}/${record.path}: supporting file cannot be marked mapped`);
      }
    }
    for (const group of groups) {
      for (const legacy of group.legacy) assert.ok(recordsByPath.has(legacy.path), `${family}/${legacy.path}: missing from pinned inventory`);
    }
  }

  const fieldsUtilsPath = 'projects/ccd-case-ui-toolkit/src/lib/shared/services/fields/fields.utils.spec.ts';
  const fieldsUtilsRecord = ledger.sources.toolkit.testFiles.find(record => record.path === fieldsUtilsPath);
  const fieldsUtilsGroup = ledger.groups.find(group => group.id === 'toolkit-fields-utils');
  assert.equal(fieldsUtilsRecord?.disposition, 'mapped', `${fieldsUtilsPath}: reconciled test inventory`);
  assert.equal(fieldsUtilsGroup?.legacy[0]?.path, fieldsUtilsPath);
  assert.equal(fieldsUtilsGroup?.core.length, 109, 'all upstream FieldsUtils test cases map to required Core outcomes');

  const toolkitCounterparts = [
    ['toolkit-field-read', 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/base-field/field-read.component.spec.ts', 5],
    ['toolkit-field-write', 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/base-field/field-write.component.spec.ts', 5],
    ['toolkit-collection-read', 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/collection/read-collection-field.component.spec.ts', 6],
    ['toolkit-form-value', 'projects/ccd-case-ui-toolkit/src/lib/shared/services/form/form-value.service.spec.ts', 66],
  ];
  for (const [id, path, upstreamCaseCount] of toolkitCounterparts) {
    const record = ledger.sources.toolkit.testFiles.find(item => item.path === path);
    const group = ledger.groups.find(item => item.id === id);
    assert.equal(record?.disposition, 'mapped', `${path}: reconciled test inventory`);
    assert.equal(group?.legacy[0]?.path, path);
    assert.equal(group?.core.length, upstreamCaseCount, `${path}: all upstream cases map to required Core outcomes`);
  }
});

test('Toolkit case-flag writer inventory records its partial scenario cross-reference without claiming one-to-one parity', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const sourcePath = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/case-flag/write-case-flag-field.component.spec.ts';
  const record = ledger.sources.toolkit.testFiles.find(item => item.path === sourcePath);
  const group = ledger.groups.find(item => item.id === 'toolkit-case-flag-writer-unit-parity');
  assert.equal(record?.disposition, 'mapped');
  assert.equal(group?.legacy[0]?.path, sourcePath);
  assert.deepEqual(group?.legacy[0]?.caseInventory, { active: 66, skipped: 1 });
  assert.equal(group?.core.length, 74);
  assert.ok(group?.gaps.some(gap => /Case-by-case assertion parity .* remains open/.test(gap)));
  assert.ok(group?.core.every(contract => inventory.editorUnit.required.includes(contract.id)));
});

test('Toolkit case-edit-submit evidence includes the new Core contracts and keeps case-level parity open', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'toolkit-case-edit-submit-action-state');
  const expected = [
    ['editorUnit', 'CaseEditSubmitComponent public behavior detects unresolved placeholder text only when a string contains a placeholder'],
    ['editorUnit', 'Case edit submit review and completion contract does not duplicate a flag already present in the current submission'],
    ['editorUnit', 'Case edit submit review and completion contract leaves current flag details unchanged when the initial snapshot has no details'],
    ['editorDrivers', { projectName: 'chromium', title: 'renders the default Submit label when the event has no custom button label', file: 'tests/editor/runner.spec.mjs' }],
    ['editorDrivers', { projectName: 'chromium', title: 'case edit submit renders enabled event notes and submits their values', file: 'tests/editor/runner.spec.mjs' }]
  ];

  assert.deepEqual(group?.legacy[0]?.caseInventory, { active: 55, skipped: 0 });
  for (const [lane, id] of expected) {
    assert.ok(group?.core.some(contract => contract.lane === lane && JSON.stringify(contract.id) === JSON.stringify(id)));
  }
  assert.ok(group?.gaps.some(gap => /55-case source review leaves partial or unverified evidence/.test(gap)));
  assert.ok(group?.gaps.some(gap => /consumer application integration/.test(gap)));
});

test('Toolkit session storage source cases link to the required Core forwarding contract', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const sourcePath = 'projects/ccd-case-ui-toolkit/src/lib/shared/services/session/session-storage-service.spec.ts';
  const sourceHash = 'd02bcdde30cb16d82c1e061e3a0e28028a7b328c99a4a0d80271f08d39b1ba5a';
  const contractId = 'storage forwards set, get, remove and clear with exact values';
  const scenarios = [
    'should allow setting the item',
    'should allow getting the item',
    'should allow removing the item',
    'should allow clearing the store'
  ];
  const record = ledger.sources.toolkit.testFiles.find(item => item.path === sourcePath);
  const group = ledger.groups.find(item => item.id === 'toolkit-session-storage-forwarding');
  const source = group?.legacy.find(item => item.path === sourcePath);

  assert.equal(record?.disposition, 'mapped');
  assert.equal(record?.sourceSpecSha256, sourceHash);
  assert.deepEqual(record?.caseInventory, { active: 4, skipped: 0 });
  assert.deepEqual(record?.scenarios, scenarios);
  assert.equal(source?.sourceSpecSha256, sourceHash);
  assert.deepEqual(source?.caseInventory, { active: 4, skipped: 0 });
  assert.deepEqual(source?.scenarios, scenarios);
  assert.deepEqual(source?.caseMappings.map(mapping => mapping.sourceScenario), scenarios);
  assert.ok(source?.caseMappings.every(mapping => mapping.coreId === contractId && mapping.status === 'mapped'));
  assert.deepEqual(group?.core, [{ lane: 'unit', id: contractId }]);
  assert.ok(inventory.unit.required.includes(contractId));
});

test('Toolkit read primitive mappings pin each active upstream assertion and Core browser contract', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const host = readFileSync(new URL('./editor/read-primitives-host.ts', import.meta.url), 'utf8');
  const title = 'renders primitive read fields through the Core registry and the TextArea component directly';
  assert.match(host, /field\('text-value', 'Text'/, 'Text uses the exact Toolkit field type');
  assert.match(host, /field\('textarea-direct', 'Text'/, 'TextArea source component receives the exact Toolkit field type');
  assert.match(host, /field\('textarea-value', 'TextArea'/, 'Core registry TextArea configuration is separately exercised');
  assert.match(host, /field\('number-value', 'Number'/, 'Number read field uses the exact Toolkit field type');
  assert.match(host, /field\('yes-no-value', 'YesOrNo'/, 'YesOrNo read field uses the exact Toolkit field type');
  assert.match(host, /field\('money-value', 'MoneyGBP'/, 'Money read field uses the exact Toolkit field type');
  const expected = [
    ['toolkit-read-primitives-number', 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/number/read-number-field.component.spec.ts', 'e24dccd02132436d92db619f6d3f785ea3121e01008830297f22bcf1bc83632f', 4, [
      'render provided value as number', 'render undefined value as empty string', 'render null value as empty string',
      'should register readonly case field value with form group'
    ]],
    ['toolkit-read-primitives-money-gbp', 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/money-gbp/read-money-gbp-field.component.spec.ts', 'e25babc73e916d278bbbfc22d0a53373e32637dd9c9f32275aa098f23297772b', 19, [
      'should render provided value as GBP currency', 'should render provided negative value as GBP currency',
      'should prefix pences with leading 0.', 'should prefix negative pences with leading 0.',
      'should format large number with commas', 'should format large negative number with commas',
      'should render undefined value as empty string', 'should render null value as empty string',
      'should render unsupported values as empty string', 'should render provided value as GBP currency',
      'should render provided negative value as GBP currency', 'should prefix pences with leading 0.',
      'should prefix negative pences with leading 0.', 'should format large number with commas',
      'should format negative large number with commas', 'should render undefined value as empty string',
      'should render null value as empty string', 'should render unsupported values as empty string',
      'should register readonly case field value with form group'
    ]],
    ['toolkit-read-primitives-yes-no', 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/yes-no/read-yes-no-field.component.spec.ts', 'd35dcdb276d9f216c7a411402b0f316d3886fd33586e1419f25334d3880704de', 2, [
      'should set formattedValue based on YesNoService::format method', 'should register readonly case field value with form group'
    ]],
    ['toolkit-read-primitives-text', 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/text/read-text-field.component.spec.ts', '8e1ef1d53555e75ec0ee61ae0a5848c09ff7f40f3b09cc89a73cfdf8fa1de5dc', 4, [
      'render provided value as text', 'render undefined value as empty string', 'render null value as empty string',
      'should register readonly case field value with form group'
    ]],
    ['toolkit-read-primitives-text-area', 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/text-area/read-text-area-field.component.spec.ts', 'fbb619b574bdb7cceed7cb433ffd8ff3a28e4ee5e744cc4cb5974eca71454792', 5, [
      'render provided value as text', 'render undefined value as empty string', 'render null value as empty string',
      'render text using `pre-wrap` styling to render line breaks', 'should register readonly case field value with form group'
    ]]
  ];

  for (const [id, path, sourceSpecSha256, active, scenarios] of expected) {
    const record = ledger.sources.toolkit.testFiles.find(item => item.path === path);
    const group = ledger.groups.find(item => item.id === id);
    assert.equal(record?.disposition, 'mapped', `${path}: source disposition`);
    assert.equal(record?.sourceSpecSha256, sourceSpecSha256, `${path}: exact pinned source hash`);
    assert.deepEqual(record?.caseInventory, { active, skipped: 0 }, `${path}: active and skipped cases`);
    assert.deepEqual(group?.legacy[0]?.scenarios, scenarios, `${path}: exact scenario crosswalk`);
    assert.equal(group?.legacy[0]?.sourceSpecSha256, sourceSpecSha256, `${path}: behavior group source hash`);
    assert.deepEqual(group?.legacy[0]?.caseInventory, { active, skipped: 0 }, `${path}: behavior group inventory`);
    assert.deepEqual(group?.core, [{ lane: 'editorDrivers', id: {
      projectName: 'chromium', title, file: 'tests/editor/runner.spec.mjs'
    } }], `${path}: registered native browser proof`);
    assert.equal(group?.consumerAcceptance, 'pending', `${path}: consumer gate`);
    assert.ok(group?.gaps.some(gap => /consuming application route and human acceptance/.test(gap)), `${path}: adoption gate`);
  }
});

test('Toolkit linked-case reader pins its rendered Core Show and Hide workflow', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const sourcePath = 'playwright_tests/tests/linked-cases-workflow.spec.ts';
  const sourceHash = '970043ff52ac80c8b61af824fad2127572544bf9758997aa9ee0c7c73e7787a6';
  const sourceScenario = 'renders linked-to cases and reveals linked-from cases on request';
  const title = 'linked-case reader renders outgoing cases and reveals incoming cases on request';
  const record = ledger.sources.toolkit.testFiles.find(item => item.path === sourcePath);
  const group = ledger.groups.find(item => item.id === 'toolkit-linked-case-reader-rendered');

  assert.equal(record?.disposition, 'mapped');
  assert.equal(record?.sourceSpecSha256, sourceHash);
  assert.deepEqual(record?.caseInventory, { active: 1, skipped: 0 });
  assert.deepEqual(record?.scenarios, [sourceScenario]);
  assert.equal(group?.legacy[0]?.sourceSpecSha256, sourceHash);
  assert.deepEqual(group?.legacy[0]?.scenarios, [sourceScenario]);
  assert.deepEqual(group?.core, [{
    lane: 'editorDrivers',
    id: { projectName: 'chromium', title, file: 'tests/editor/runner.spec.mjs' }
  }]);
  assert.ok(group?.gaps.some(gap => /Synthetic responses/.test(gap)));
  assert.ok(inventory.editorDrivers.required.some(item => item.projectName === 'chromium' && item.title === title));
});
