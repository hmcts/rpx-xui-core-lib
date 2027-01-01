import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parse } from 'node-html-parser';
import { validateMapping, renderMatrix } from '../scripts/feature-evidence-matrix.mjs';
const inventory = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
const mapping = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
const copy = value => structuredClone(value);
const legacyCaseMappingStatuses = new Set([
  'full', 'gap', 'mapped', 'owner-gated-divergence', 'partial', 'partial-subscenario', 'retired',
  'skipped', 'split-evidence', 'unassessed', 'unmapped'
]);
const hasPartialFileMappingEvidence = (record, mappings) => {
  const validMappings = mappings.filter(item => typeof item.sourceScenario === 'string'
    && item.sourceScenario.trim().length > 0
    && legacyCaseMappingStatuses.has(item.status));
  const hasExplicitPartial = validMappings.some(item => item.status === 'partial' || item.status === 'partial-subscenario');
  const hasMappedAndUnmapped = validMappings.some(item => item.status === 'mapped')
    && validMappings.some(item => item.status === 'unmapped');
  const scenarios = new Set(validMappings.map(item => item.sourceScenario));
  const active = record.caseInventory?.active;
  const hasUnlistedActiveScenarios = Number.isInteger(active)
    && active > 0
    && scenarios.size > 0
    && scenarios.size < active;
  return hasExplicitPartial || hasMappedAndUnmapped || hasUnlistedActiveScenarios;
};
test('every current required contract is explicitly mapped once', () => validateMapping(inventory, mapping));
test('Toolkit role runtime API evidence pins its source declaration and tested public entry', () => {
  const feature = mapping.features.find(item => item.feature === 'Toolkit role public runtime API');
  assert.deepEqual(feature?.source, {
    repository: 'hmcts/ccd-case-ui-toolkit',
    revision: 'b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc',
    path: 'projects/ccd-case-ui-toolkit/src/lib/shared/domain/case-view/role-request.model.ts',
    sha256: '913044d3a10d26bb3d1e08577306dbcfcfb35fa4910a83ec1841acf4c49d0b6f'
  });
  assert.ok(feature.contracts.editorUnit.includes('Toolkit role runtime API exposes the pinned values from the editor-source entry and shares RoleCategory identity'));
  assert.ok(feature.contracts.roleUnit.includes('Toolkit role API values are exported from the public notifier entry'));
});
test('Multipage journey contracts are attributed to the Case editor journey-state feature', () => {
  const ids = [
    'Multipage journey state migration contract advances only the first unfinished journey',
    'Multipage journey state migration contract exposes the at-start state to journey owners',
    'Multipage journey state migration contract returns to the last journey that is not at its start',
    'Multipage journey state migration contract routes Previous to the instigator when empty or at the start of every journey',
    'Multipage journey state migration contract routes next to the instigator when no journey remains or every journey is finished',
    'Multipage journey state migration contract stores and resets journey collection, instigator and keyed journey state'
  ];
  const feature = mapping.features.find(item => item.feature === 'Case editor: Multipage journey state');
  const markdown = mapping.features.find(item => item.feature === 'Markdown instance rendering and service-owned policy');
  assert.deepEqual(feature?.contracts.editorUnit, ids);
  assert.ok(ids.every(id => inventory.editorUnit.required.includes(id)));
  assert.ok(ids.every(id => !markdown?.contracts.editorUnit.includes(id)));
  for (const id of ids) {
    const assignments = mapping.features.flatMap(item => item.contracts.editorUnit ?? []).filter(candidate => candidate === id);
    assert.equal(assignments.length, 1, `${id} must be assigned to exactly one feature`);
  }
});
test('missing mapping fails closed', () => { const m = copy(mapping); Object.values(m.features[0].contracts)[0].pop(); assert.throws(() => validateMapping(inventory, m), /Missing|Invalid/); });
test('duplicate mapping fails closed', () => { const m = copy(mapping); const ids = Object.values(m.features[0].contracts)[0]; ids.push(ids[0]); assert.throws(() => validateMapping(inventory, m), /Duplicate or ambiguous/); });
test('unknown contract fails closed', () => { const m = copy(mapping); Object.values(m.features[0].contracts)[0][0] = 'unknown'; assert.throws(() => validateMapping(inventory, m), /Unknown/); });
test('a newly required contract fails closed until reviewed', () => { const value = copy(inventory); value.unit.required.push('new contract'); assert.throws(() => validateMapping(value, mapping), /Missing/); });
test('unavailable evidence makes no passing or coverage claim', () => { const html = renderMatrix('unavailable', mapping, {}, inventory); assert.match(html, /not coverage or a complete feature inventory/); assert.match(html, /unclassified/); assert.match(html, /unavailable|incomplete/i); assert.doesNotMatch(html, /required cases passed/); });

test('CommonLib demo shell and Lighthouse suites remain supporting evidence outside Core parity', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const common = ledger.sources.common.testFiles;
  const shell = common.find(item => item.path === 'e2e/accessibility/accessibility-shell.spec.ts');
  const lighthouse = common.find(item => item.path === 'e2e/accessibility/lighthouse.spec.ts');
  const groupedPaths = new Set(ledger.groups.flatMap(group => (group.legacy ?? []).map(item => item.path)));

  assert.deepEqual([shell?.disposition, shell?.sourceSpecSha256, shell?.caseInventory], [
    'supporting',
    '809f22cc93f6a4ea2c8ac6ae9f38f4bfe977d519bc1952e6844dfd0e1d234aa6',
    { active: 37, skipped: 0 }
  ]);
  assert.deepEqual([lighthouse?.disposition, lighthouse?.sourceSpecSha256, lighthouse?.caseInventory], [
    'supporting',
    'ef85dbba9d86b5fb2b34366b0c9f70c44a3ba820381233eb1d57c5b24c01cd11',
    { active: 2, skipped: 0 }
  ]);
  assert.match(shell?.rationale ?? '', /consumer demo shell.*excluded from Core parity counts/);
  assert.match(lighthouse?.rationale ?? '', /accessibility assurance owners.*excluded from Core library parity counts/);
  assert.equal(groupedPaths.has(shell.path), false);
  assert.equal(groupedPaths.has(lighthouse.path), false);
});

test('Toolkit current-master caseworker source maps all ten active scenarios', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const sourcePath = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/case-editor/services/case-worker.service.spec.ts';
  const sourceHash = 'c5487d0ba2642acdf21bcd3e220ca198a76755b170c9123d07ce2190e8931400';
  const group = ledger.groups.find(item => item.id === 'toolkit-caseworker-service');
  const source = group?.legacy.find(item => item.path === sourcePath);
  const currentSource = ledger.sources.toolkit.sourceOverlays
    .find(item => item.revision === 'aa05ad3776c691e94d4665b425302c17fb9fb160')
    ?.testFiles.find(item => item.path === sourcePath);
  const adminId = 'CaseworkerService migration contract returns only ADMIN users for an ADMIN-only search, including users with multiple roles';
  const emptyCacheId = 'CaseworkerService migration contract returns an empty list when the staff cache has no users';

  assert.deepEqual([currentSource?.sourceSpecSha256, currentSource?.caseInventory, currentSource?.disposition],
    [sourceHash, { active: 10, skipped: 0 }, 'mapped']);
  assert.deepEqual([source?.sourceSpecSha256, source?.caseInventory, source?.caseMappings.length],
    [sourceHash, { active: 10, skipped: 0 }, 10]);
  assert.equal(source?.caseMappings.find(item => item.sourceScenario === 'should find users matching ADMIN')?.coreIds[0], adminId);
  assert.equal(source?.caseMappings.find(item => item.sourceScenario === 'should return an empty list when the cache returns no users')?.coreIds[0], emptyCacheId);
  assert.ok([adminId, emptyCacheId].every(id => inventory.editorUnit.required.includes(id)));
  const feature = mapping.features.find(item => item.feature === 'CaseworkerService migration contract');
  assert.ok([adminId, emptyCacheId].every(id => feature?.contracts.editorUnit.includes(id)));
  assert.ok([adminId, emptyCacheId].every(id => group?.core.some(contract => contract.id === id)));
});

test('Toolkit current-master StaffUser model spec is type-only supporting evidence', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const source = ledger.sources.toolkit.sourceOverlays
    .find(item => item.revision === 'b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc')
    ?.testFiles.find(item => item.path === 'projects/ccd-case-ui-toolkit/src/lib/shared/domain/work-allocation/staff-user.model.spec.ts');
  const publicTypeContract = readFileSync(new URL('./package/toolkit-public-contract-types.ts', import.meta.url), 'utf8');

  assert.deepEqual([source?.disposition, source?.sourceSpecSha256, source?.caseInventory], [
    'supporting',
    '884e27a2c06b5134442b60a287562e443071250239a1cbd1f66e7c20a7afe7a4',
    { active: 1, skipped: 0 }
  ]);
  assert.match(source?.rationale ?? '', /type-only.*not a runtime parity claim/);
  for (const typeName of ['StaffUser', 'StaffUserRoleCategory', 'StaffUserSearchConfiguration']) {
    assert.match(publicTypeContract, new RegExp(`\\b${typeName}: ${typeName};`));
  }
});

test('Toolkit current readonly collection table maps source expansion separately from sort-triggered expansion', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const revision = 'b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc';
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/complex/read-complex-field-collection-table.component.spec.ts';
  const sourceHash = 'b5cbc36afa559544b88f9d04b010fd69269239a40a3515b53e0705906c1601a3';
  const source = ledger.sources.toolkit.sourceOverlays.find(item => item.revision === revision)
    ?.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'toolkit-current-readonly-collection-table');
  const legacy = group?.legacy.find(item => item.path === path);
  const mappings = legacy?.caseMappings ?? [];
  const prefix = 'Readonly collection table public composition ';
  const projection = prefix + 'projects declared column order and exact row values through real field readers';
  const nested = prefix + 'expands distinct nested values and exact formatted case links without mixing persisted rows';
  const sourceShaped = prefix + 'renders the source-shaped nested company rows through their readers and two case links';
  const simpleRows = prefix + 'renders source-shaped two-column rows and expanded values through public readers';

  assert.deepEqual([source?.disposition, source?.sourceSpecSha256, source?.caseInventory],
    ['partial', sourceHash, { active: 8, skipped: 0 }]);
  assert.deepEqual([legacy?.sourceSpecSha256, legacy?.caseInventory], [sourceHash, source.caseInventory]);
  assert.deepEqual(mappings.map(item => [item.sourceLine, item.status, item.coreIds]), [
    [139, 'mapped', [projection]],
    [148, 'mapped', [projection, nested, simpleRows]],
    [205, 'mapped', [prefix + 'sorts Text rows in both directions through the actual header without losing row data']],
    [213, 'mapped', [prefix + 'sorts RichTextArea rows in both directions through the actual header without losing row data']],
    [221, 'mapped', [prefix + 'sorts Number rows numerically in both directions through the actual header without losing row data']],
    [349, 'mapped', [projection, nested, sourceShaped]],
    [381, 'mapped', [nested, sourceShaped]],
    [389, 'partial', [nested]]
  ]);
  assert.deepEqual(legacy.scenarios, mappings.map(item => item.sourceScenario));
  assert.match(mappings.find(item => item.sourceLine === 349)?.note ?? '', /source test never asserts that reader.*does not establish a source null-versus-undefined divergence/i);
  const feature = mapping.features.find(item => item.feature === 'Case editor: readonly collection tables');
  const coreIds = mappings.flatMap(item => item.coreIds);
  assert.ok(coreIds.every(id => inventory.editorUnit.required.includes(id)
    && feature?.contracts.editorUnit.includes(id) && group.core.some(item => item.lane === 'editorUnit' && item.id === id)));
  assert.match(group.rationale, /adds no source-case credit/);
  assert.equal(group.owner.acceptance, 'pending');
  assert.equal(group.consumerAcceptance, 'pending');
});

test('Toolkit organisation writer and close-query construction cases map to the registered Core fixtures', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const requiredSpecs = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const toolkit = ledger.sources.toolkit;
  const current = toolkit.sourceOverlays.find(item => item.revision === '1323f52f622aa8ca2f3af9adef120edf8124d089');
  const group = ledger.groups.find(item => item.id === 'toolkit-writer-and-close-query-construction');
  const palettePath = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/';
  const expected = [
    ['organisation/write-organisation-complex-field.component.spec.ts', '42cbe198f57fa1d28274664e1df4f44ba211f34f7bfed5458e8ef9d82abb4c89', 28,
      'Migrated Toolkit component parity renders selected organisation identity in the writer hidden fields', 'Case editor: fields and forms'],
    ['query-management/components/close-query/close-query.component.spec.ts', '19993d37f3f0d4927a7a43928d3380387a34ae73ef53006f15134ef7973fc011', 31,
      'Migrated Toolkit component parity binds the close-query checkbox to the supplied form and renders its warning', 'Case editor: documents and queries']
  ];

  assert.equal(group?.legacy.length, expected.length);
  assert.deepEqual(group.core, expected.map(([, , , id]) => ({ lane: 'editorUnit', id })));
  for (const [suffix, sourceHash, line, id, featureName] of expected) {
    const path = palettePath + suffix;
    const source = group.legacy.find(item => item.path === path);
    const baseline = toolkit.testFiles.find(item => item.path === path);
    const overlay = current?.testFiles.find(item => item.path === path);
    for (const record of [source, baseline, overlay]) {
      assert.deepEqual([record?.sourceSpecSha256, record?.caseInventory], [sourceHash, { active: 1, skipped: 0 }]);
    }
    assert.deepEqual([baseline.disposition, overlay.disposition], ['mapped', 'mapped']);
    assert.deepEqual(source.scenarios, ['should create']);
    assert.deepEqual(source.caseMappings.map(item => [item.sourceScenario, item.sourceLine, item.status, item.coreIds]),
      [['should create', line, 'mapped', [id]]]);
    assert.ok(inventory.editorUnit.required.includes(id) && requiredSpecs.includes(id));
    assert.ok(mapping.features.find(item => item.feature === featureName)?.contracts.editorUnit.includes(id));
  }
  assert.equal(group.owner.acceptance, 'pending');
  assert.equal(group.consumerAcceptance, 'pending');
});

test('Toolkit Welsh Markdown source maps language changes and the explicit null fallback', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const required = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/directives/welsh-translated-markdown/welsh-translated-markdown.directive.spec.ts';
  const hash = '7688c3811c00617961d9838b2d1272886834b69afb29bfc154a832ddee84b85c';
  const id = 'Query qualification renders Welsh detail and English fallback with the host Markdown renderer';
  const group = ledger.groups.find(item => item.id === 'toolkit-welsh-translated-markdown');
  const source = group?.legacy[0];
  const inventoryRecord = ledger.sources.toolkit.testFiles.find(item => item.path === path);

  assert.deepEqual([source?.path, source?.sourceSpecSha256, source?.caseInventory],
    [path, hash, { active: 4, skipped: 0 }]);
  assert.deepEqual([inventoryRecord?.disposition, inventoryRecord?.sourceSpecSha256, inventoryRecord?.caseInventory],
    ['mapped', hash, { active: 4, skipped: 0 }]);
  assert.deepEqual(source.caseMappings.map(row => [row.sourceScenario, row.sourceLine]), [
    ['should display English markdown by default', 58],
    ['should display Welsh markdown when language is "cy"', 64],
    ['should fall back to English if markdown_cy is missing', 72],
    ['should update content when language changes dynamically', 85]
  ]);
  assert.ok(source.caseMappings.every(row => row.status === 'mapped' && row.coreIds.length === 1 && row.coreIds[0] === id));
  assert.match(source.caseMappings[2].note, /explicit null/);
  assert.deepEqual(group.core, [{ lane: 'editorUnit', id }]);
  assert.ok(inventory.editorUnit.required.includes(id) && required.includes(id));
  assert.ok(mapping.features.find(item => item.feature === 'Query qualification')?.contracts.editorUnit.includes(id));
  assert.equal(group.owner.acceptance, 'pending');
  assert.equal(group.consumerAcceptance, 'pending');
});

test('Toolkit query detail and completion construction map to existing rendered Core fixtures', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const requiredSpecs = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const toolkit = ledger.sources.toolkit;
  const revision = '1323f52f622aa8ca2f3af9adef120edf8124d089';
  const historical = '64356ad3baa57f6dbb5b40bd946eda80317e2f8a';
  const overlay = toolkit.sourceOverlays.find(item => item.revision === revision);
  const group = ledger.groups.find(item => item.id === 'toolkit-query-detail-and-completion-construction');
  const folder = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/query-management/components/';
  const expected = [
    ['qualifying-questions/qualifying-question-detail/qualifying-question-detail.component.spec.ts',
      'b5f06423ca8dc27e846ee241f7279e728384b566ab474236b767c909ad2e63f3', 25,
      'Query qualification renders Welsh detail and English fallback with the host Markdown renderer', 'Query qualification'],
    ['query-event-completion/query-event-completion.component.spec.ts',
      'fc565dd5ee5789ad661de8251c2d787d51ab5ffa90113b6f94c6853e8912c260', 29,
      'Migrated Toolkit component parity passes completion parameters to the child and forwards its callback to the handler',
      'Case editor: documents and queries']
  ];

  assert.equal(toolkit.revision, historical);
  assert.equal(group?.legacy.length, expected.length);
  assert.deepEqual(group.core, expected.map(([, , , id]) => ({ lane: 'editorUnit', id })));
  for (const [suffix, hash, line, id, feature] of expected) {
    const path = folder + suffix;
    const source = group.legacy.find(item => item.path === path);
    const baseline = toolkit.testFiles.filter(item => item.path === path);
    const current = overlay?.testFiles.filter(item => item.path === path);
    for (const records of [baseline, current]) {
      assert.deepEqual(records?.map(item => [item.disposition, item.sourceSpecSha256, item.caseInventory]),
        [['mapped', hash, { active: 1, skipped: 0 }]]);
    }
    assert.deepEqual([source?.sourceSpecSha256, source?.caseInventory, source?.scenarios],
      [hash, { active: 1, skipped: 0 }, ['should create']]);
    assert.deepEqual(source.caseMappings.map(item => [item.sourceScenario, item.sourceLine, item.status, item.coreIds]),
      [['should create', line, 'mapped', [id]]]);
    assert.ok(inventory.editorUnit.required.includes(id) && requiredSpecs.includes(id));
    assert.ok(mapping.features.find(item => item.feature === feature)?.contracts.editorUnit.includes(id));
  }
  assert.equal(group.owner.acceptance, 'pending');
  assert.equal(group.consumerAcceptance, 'pending');
});

test('CommonLib ManageSession countdown scenarios map to exact current-source Core contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const sourcePath = 'projects/exui-common-lib/src/lib/services/manage-session/manage-session.services.spec.ts';
  const sourceHash = '38d4c931b7b9d599bad3f535bb9ffa5382281cbacf9f9814b21c796f19dd081d';
  const group = ledger.groups.find(item => item.id === 'common-manage-session-event-controls');
  const source = group?.legacy.find(item => item.path === sourcePath);
  const inventoryRecord = ledger.sources.common.testFiles.find(item => item.path === sourcePath);
  const expectedCaseMappings = [
    {
      sourceScenario: 'should configure idle, interrupts, keepalive and watching from the public config',
      coreIds: ['Manage Session retains the calculated idle schedule and interrupt contract'],
      status: 'mapped'
    },
    {
      sourceScenario: 'should emit a signout event when idle times out',
      coreIds: ['Manage Session emits existing modal, signout and keepalive state values'],
      status: 'mapped'
    },
    {
      sourceScenario: 'should emit a visible seconds countdown at and below one minute',
      coreIds: [
        'Manage Session emits existing modal, signout and keepalive state values',
        'Manage Session preserves countdown boundaries and interleaved event order'
      ],
      status: 'mapped'
    },
    {
      sourceScenario: 'should round countdowns above one minute up to whole minutes',
      coreIds: ['Manage Session preserves countdown boundaries and interleaved event order'],
      status: 'mapped'
    },
    {
      sourceScenario: 'should deduplicate consecutive countdowns with the same displayed value',
      coreIds: [
        'Manage Session emits existing modal, signout and keepalive state values',
        'Manage Session preserves countdown boundaries and interleaved event order'
      ],
      status: 'mapped'
    },
    {
      sourceScenario: 'should emit a hidden modal reset 250 milliseconds after idle ends',
      coreIds: ['Manage Session emits existing modal, signout and keepalive state values'],
      status: 'mapped'
    },
    {
      sourceScenario: 'should configure and emit keepalive events through the public stream',
      coreIds: ['Manage Session emits existing modal, signout and keepalive state values'],
      status: 'mapped'
    },
    {
      sourceScenario: 'should preserve event order across warning, keepalive and timeout notifications',
      coreIds: ['Manage Session preserves countdown boundaries and interleaved event order'],
      status: 'mapped'
    }
  ];
  const coreIds = [...new Set(expectedCaseMappings.flatMap(item => item.coreIds))];
  const feature = mapping.features.find(item => item.feature === 'Idle session runtime services');

  assert.deepEqual([source?.sourceSpecSha256, source?.caseInventory, source?.caseMappings.length],
    [sourceHash, { active: 8, skipped: 0 }, 8]);
  assert.deepEqual([inventoryRecord?.sourceSpecSha256, inventoryRecord?.caseInventory, inventoryRecord?.disposition],
    [sourceHash, { active: 8, skipped: 0 }, 'mapped']);
  assert.deepEqual(source.caseMappings, expectedCaseMappings);
  assert.ok(coreIds.every(id => inventory.unit.required.includes(id)
    && feature?.contracts.unit.includes(id)
    && group.core.some(item => item.lane === 'unit' && item.id === id)));
  assert.equal(group.owner.acceptance, 'pending');
  assert.equal(group.consumerAcceptance, 'pending');
});

test('Toolkit case-edit generic errors maps only the pinned construction assertion', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const requiredSpecs = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const toolkit = ledger.sources.toolkit;
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/case-editor/case-edit-generic-errors/case-edit-generic-errors.component.spec.ts';
  const revision = '1323f52f622aa8ca2f3af9adef120edf8124d089';
  const hash = '424cf6e839b4e4f768072dc2ceda1e60f4eb16d2a1b85ab2c570c0307eaacbeb';
  const current = toolkit.sourceOverlays.find(item => item.revision === revision);
  const group = ledger.groups.find(item => item.id === 'toolkit-case-edit-generic-errors-construction');
  const id = 'Editor error summary accessibility renders generic and detailed event errors while suppressing the generic fallback for callback errors or warnings';
  const counts = { active: 1, skipped: 0 };

  assert.equal(toolkit.revision, '64356ad3baa57f6dbb5b40bd946eda80317e2f8a');
  for (const records of [toolkit.testFiles, current?.testFiles]) {
    assert.deepEqual(records?.filter(item => item.path === path)
      .map(item => [item.disposition, item.sourceSpecSha256, item.caseInventory]), [['mapped', hash, counts]]);
  }
  assert.equal(group?.legacy.length, 1);
  const [source] = group.legacy;
  assert.match(source.runner, new RegExp(revision));
  assert.deepEqual([source.path, source.sourceSpecSha256, source.caseInventory, source.scenarios],
    [path, hash, counts, ['should initialize']]);
  assert.deepEqual(source.caseMappings.map(item => [item.sourceScenario, item.sourceLine, item.status, item.coreIds]),
    [['should initialize', 4, 'mapped', [id]]]);
  assert.deepEqual(group.core, [{ lane: 'editorUnit', id }]);
  assert.ok(inventory.editorUnit.required.includes(id) && requiredSpecs.includes(id));
  assert.ok(mapping.features.find(item => item.feature === 'Case editor: editor and services')?.contracts.editorUnit.includes(id));
  assert.equal(group.owner.acceptance, 'pending');
  assert.equal(group.consumerAcceptance, 'pending');
});

test('Node userTimeout crosswalk accounts for all eight pinned active source cases', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const sourcePath = 'src/common/util/userTimeout.spec.ts';
  const sourceHash = '1a7beec1c0757ba321e2a456fe1dd811be7530cec97e9cd7253cede4e868da91';
  const group = ledger.groups.find(item => item.id === 'node-timeout-precedence');
  const sourceInventory = ledger.sources.node.testFiles.find(item => item.path === sourcePath);
  const source = group?.legacy.find(item => item.path === sourcePath);
  const orderedMatchId = 'getUserSessionTimeout matches configuration order and sorts roles in place';
  const fallbackId = 'getUserSessionTimeout returns the same mutable fallback for unmatched and empty roles';
  const expectedMappings = [
    ["should return the FIRST matching Session Timeout, if one of a User's Roles matches that Session Timeout's pattern.", 'mapped', [orderedMatchId]],
    ["should return the LAST MATCHING Session Timeout, if there are NO User Role's that match the previous reg ex patterns ie.", 'mapped', [orderedMatchId]],
    ['should return the SECOND matching Session Timeout, if the Session Timeout reg ex pattern DOES NOT matchthe FIRST Session Timeout pattern.', 'mapped', [orderedMatchId]],
    ['should return the DEFAULT_SESSION_TIMEOUT if the XUI team accidentally sets an incorrect default reg ex pattern.', 'mapped', [fallbackId]],
    ['should return the DEFAULT_SESSION_TIMEOUT if the XUI team accidentally does not set a DEFAULT Session Timeout via theconfiguration.', 'mapped', [fallbackId]],
    ['should return the DEFAULT_SESSION_TIMEOUT if there are no User Roles.', 'mapped', [fallbackId]],
    ['should give preference to Session Timeout patterns in a PRIORITY ORDER. A pattern nearer to the top of the list is higher priority.', 'mapped', [orderedMatchId]],
    ["should sort the User's Roles alphabetically, so that a priority order can be given to the Session Timeoutconfiguration list.", 'mapped', [orderedMatchId]]
  ];

  assert.equal(sourceInventory?.disposition, 'mapped');
  assert.equal(sourceInventory?.sourceSpecSha256, sourceHash);
  assert.deepEqual(sourceInventory?.caseInventory, { active: 8, skipped: 0 });
  assert.match(source?.runner ?? '', /ebcdb88c8d8fdb819d035d1942d380ea0b647ec9/);
  assert.equal(source?.sourceSpecSha256, sourceHash);
  assert.deepEqual(source?.caseInventory, { active: 8, skipped: 0 });
  assert.deepEqual(source?.caseMappings.map(({ sourceScenario, status, coreIds }) => [sourceScenario, status, coreIds]), expectedMappings);
  assert.deepEqual(source?.scenarios, expectedMappings.map(([scenario]) => scenario));
  assert.deepEqual(group?.core.map(item => item.id), [orderedMatchId, fallbackId]);
  for (const id of [orderedMatchId, fallbackId]) assert.ok(inventory.nodeUnit.required.includes(id), `required Core contract exists: ${id}`);
  assert.equal(source?.caseMappings.filter(item => item.status === 'mapped').length, 8);
  assert.equal(source?.caseMappings.filter(item => item.status === 'partial').length, 0);
});

test('CommonLib feature-toggle lifecycle maps only the two pinned L2 view journeys', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const source = ledger.sources.common.sourceOverlays.find(item => item.revision === '1594ec65f6262368fb7e013c773961dd59aecf81')
    ?.testFiles.find(item => item.path === 'e2e/src/lifecycle.spec.ts');
  const group = ledger.groups.find(item => item.id === 'common-feature-toggle-render-lifecycle');
  const legacy = group?.legacy.find(item => item.path === 'e2e/src/lifecycle.spec.ts');
  const expectedHash = '3b4a0b5746b6e8926382ab22cb81ec234dc72834948b216e40fa7c2af2c2e1f7';
  const mappedScenarios = [
    'L2 repeated enable retains the feature view and re-enabling after disable recreates it once',
    'L2 rebinding follows only the new feature key without stale content'
  ];

  assert.equal(source?.disposition, 'mapped');
  assert.equal(source?.sourceSpecSha256, expectedHash);
  assert.deepEqual(source?.caseInventory, { active: 17, skipped: 0 });
  assert.equal(legacy?.sourceSpecSha256, expectedHash);
  assert.deepEqual(legacy?.caseInventory, { active: 17, skipped: 0 });
  assert.deepEqual(legacy?.scenarios, mappedScenarios);
  assert.deepEqual(legacy?.caseMappings.map(item => item.sourceScenario), mappedScenarios);
  for (const id of [
    'directive keeps one embedded view for repeated enabled emissions',
    'directive ignores previous feature emissions after rebinding and releases subscriptions'
  ]) assert.ok(inventory.featureToggleUnit.required.includes(id), `missing native contract: ${id}`);
  assert.ok(group.core.some(item => item.lane === 'browser' && item.id.title === 'feature directive retains view state on repeated enable and recreates the view after disable'));
  assert.ok(group.gaps.some(gap => /fifteen of the seventeen.*outside this feature-toggle group/i.test(gap)
    && /thirteen.*mapped by common-lifecycle-service-message-display/i.test(gap)));
});

test('CommonLib checkbox threshold maps strict boolean transitions from the pinned scenario', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const path = 'e2e/src/remaining-coverage.spec.ts';
  const hash = 'd8783209afd705f9aecfc17c001564ccd953a5569c5fbba94da2754a3b736369';
  const counts = { active: 11, skipped: 0 };
  const scenario = 'validator edge states cover calendar, empty and disabled groups, and non-boolean values';
  const initialStringId = 'configured checkbox minimum remains invalid after an initial truthy string value';
  const thresholdId = 'checkbox threshold becomes invalid when checked true is replaced by a string and recovers';
  const browserId = 'CommonLib validator edge states render calendar radio and checkbox transitions';
  const record = ledger.sources.common.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'common-checkbox-required');
  const source = group?.legacy.find(item => item.path === path);
  const feature = mapping.features.find(item => item.feature === 'Form validation');

  assert.deepEqual([record?.disposition, record?.sourceSpecSha256, record?.caseInventory], ['partial', hash, counts]);
  assert.deepEqual([source?.sourceSpecSha256, source?.caseInventory, source?.scenarios], [hash, counts, [scenario]]);
  assert.deepEqual(source.caseMappings.map(item => [item.sourceScenario, item.sourceLine, item.status, item.coreIds]),
    [[scenario, 175, 'partial-subscenario', [initialStringId, thresholdId, browserId]]]);
  assert.match(source.caseMappings[0].note, /rendered checkbox threshold.*empty and disabled radio.*blank, valid and malformed/);
  assert.match(source.caseMappings[0].note, /Core rejects the impossible calendar date that CommonLib accepted at line 187/);
  assert.ok(group.core.some(item => item.lane === 'browser' && item.id.title === browserId));
  assert.equal(mapping.features.find(item => item.feature === 'validation')?.contracts.browser.filter(item => item.title === browserId).length, 1);
  assert.ok(group.evidence.includes('https://github.com/hmcts/rpx-xui-common-lib/blob/6451c0abbc0bfc692dc95cd07c1e4b95877c3033/e2e/src/remaining-coverage.spec.ts#L194-L202'));
  assert.deepEqual(group.core.filter(item => [initialStringId, thresholdId].includes(item.id)), [
    { lane: 'unit', id: thresholdId },
    { lane: 'unit', id: initialStringId },
  ]);
  assert.equal(inventory.unit.required.filter(item => item === thresholdId).length, 1);
  assert.equal(inventory.unit.required.filter(item => item === initialStringId).length, 1);
  assert.equal(feature?.contracts.unit.filter(item => item === thresholdId).length, 1);
  assert.equal(feature?.contracts.unit.filter(item => item === initialStringId).length, 1);
  assert.equal(group.owner.acceptance, 'pending');
  assert.equal(group.consumerAcceptance, 'pending');
});

test('CommonLib spinner and loading lifecycle mappings preserve their partial source scope', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const app = ledger.sources.common.testFiles.find(item => item.path === 'e2e/src/app.spec.ts');
  const remaining = ledger.sources.common.testFiles.find(item => item.path === 'e2e/src/remaining-coverage.spec.ts');
  const spinner = ledger.groups.find(item => item.id === 'common-loading-spinner-display');
  const loading = ledger.groups.find(item => item.id === 'common-loading-token-ownership');
  const appHash = '4cef521feee29c0b98e81de814a2115f61540b1c369c9721683a5cefafc5a10a';
  const remainingHash = 'd8783209afd705f9aecfc17c001564ccd953a5569c5fbba94da2754a3b736369';

  assert.deepEqual([app?.sourceSpecSha256, app?.caseInventory, app?.disposition], [appHash, { active: 39, skipped: 0 }, 'mapped']);
  assert.deepEqual([remaining?.sourceSpecSha256, remaining?.caseInventory, remaining?.disposition], [remainingHash, { active: 11, skipped: 0 }, 'partial']);
  const spinnerLegacy = spinner?.legacy.find(item => item.path === 'e2e/src/app.spec.ts');
  assert.deepEqual(spinnerLegacy?.scenarios, [
    'should start and stop the loading spinner',
    'should switch the spinner control between start and stop states'
  ]);
  assert.ok(spinner?.core.some(item => item.lane === 'browser' && item.id.title === 'spinner start and stop controls track the mounted component state'));
  assert.ok(spinner?.gaps.some(gap => /other 37 active journeys/i.test(gap)));
  const loadingLegacy = loading?.legacy.find(item => item.path === 'e2e/src/remaining-coverage.spec.ts');
  assert.equal(loadingLegacy?.caseMappings?.[0]?.status, 'partial-subscenario');
  const loadingSpinnerId = 'spinner stays visible until the last registered loading operation finishes';
  assert.deepEqual(loadingLegacy?.caseMappings?.[0]?.coreIds, ['package.loading-state-behavior', loadingSpinnerId]);
  assert.ok(loading?.core.some(item => item.lane === 'browser' && item.id.title === loadingSpinnerId));
  assert.ok(inventory.browser.required.some(item => item.projectName === 'chromium' && item.title === loadingSpinnerId && item.file === 'tests/browser/spinner/spinner.spec.mjs'));
  assert.equal(loading?.consumerAcceptance, 'pending');
  assert.ok(loading?.gaps.some(gap => /AO application wiring.*adoption remain pending/i.test(gap)));
  assert.match(loadingLegacy?.caseMappings?.[0]?.note ?? '', /cookie and case-sharing assertions are not covered/i);
  assert.ok(loading?.gaps.some(gap => /cookie and case-sharing transitions/i.test(gap)));
  const transitions = ledger.groups.find(item => item.id === 'common-cookie-case-sharing-state-transitions');
  const transitionsLegacy = transitions?.legacy.find(item => item.path === 'e2e/src/remaining-coverage.spec.ts');
  const transitionTitle = 'cookie, loading and case-sharing state preserve their transitions';
  const transitionIds = [
    'cookie service writes a strict cookie with the current default path and expiry',
    'cookie deletion requires the matching real browser path and domain',
    'case sharing deduplicates repeated pending recipients and requests removal for existing access',
    'CommonLib cookie, loading and case sharing preserve transitions on one page'
  ];
  assert.deepEqual(transitionsLegacy?.sourceSpecSha256, remainingHash);
  assert.deepEqual(transitionsLegacy?.caseInventory, { active: 11, skipped: 0 });
  assert.deepEqual(transitionsLegacy?.scenarios, [transitionTitle]);
  assert.deepEqual(transitionsLegacy?.caseMappings?.[0]?.coreIds, transitionIds);
  assert.deepEqual([transitionsLegacy?.caseMappings?.[0]?.sourceLine, transitionsLegacy?.caseMappings?.[0]?.status], [115, 'mapped']);
  assert.match(transitionsLegacy?.caseMappings?.[0]?.note ?? '', /all three public Core services in the same browser page/i);
  const composed = inventory.browser.required.find(item => item.title === transitionIds[3]);
  assert.deepEqual(composed, { projectName: 'chromium', title: transitionIds[3], feature: 'service-transitions', file: 'tests/browser/service-transitions/service-transitions.spec.mjs' });
  assert.ok(transitions?.core.some(item => item.lane === 'browser' && item.id.title === transitionIds[3]));
  assert.equal(transitions?.consumerAcceptance, 'pending');
  assert.ok(transitions?.core.some(item => item.lane === 'browser' && item.id.title === transitionIds[0]));
  assert.ok(transitions?.core.some(item => item.lane === 'browser' && item.id.title === transitionIds[1]));
  assert.ok(transitions?.core.some(item => item.lane === 'unit' && item.id === transitionIds[2]));
  assert.ok(transitionIds.every(id => inventory.unit.required.includes(id)
    || inventory.cookieUnit.required.includes(id)
    || inventory.browser.required.some(item => item.title === id)));
  assert.ok(inventory.browser.required.some(item => item.title === 'spinner start and stop controls track the mounted component state'));
});

test('CommonLib composed public modules map the direct combined mount scenario', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'common-composed-components-mount');
  const sourcePath = 'e2e/src/remaining-coverage.spec.ts';
  const sourceHash = 'd8783209afd705f9aecfc17c001564ccd953a5569c5fbba94da2754a3b736369';
  const contract = 'CommonLib composed public modules rendered parity mounts direct terms displays and share confirmation in one host';
  const source = ledger.sources.common.testFiles.find(item => item.path === sourcePath);
  const requiredSpecs = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const mapped = group?.legacy.find(item => item.path === sourcePath)?.caseMappings?.[0];
  assert.deepEqual([source?.sourceSpecSha256, source?.caseInventory, source?.disposition], [sourceHash, { active: 11, skipped: 0 }, 'partial']);
  assert.deepEqual([mapped?.sourceScenario, mapped?.sourceLine, mapped?.status, mapped?.coreIds], ['mounts the remaining composed components directly', 9, 'mapped', [contract]]);
  assert.ok(group?.core.some(item => item.lane === 'editorUnit' && item.id === contract));
  assert.ok(inventory.editorUnit.required.includes(contract));
  assert.ok(requiredSpecs.includes(contract));
  assert.ok(mapping.features.some(item => item.feature === 'CommonLib composed public modules rendered parity' && item.contracts.editorUnit.includes(contract)));
});

test('CommonLib address crosswalk maps its postcode fixture and retains unverified service assertions', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'common-address-public-journey-partial');
  const remainingPath = 'e2e/src/remaining-coverage.spec.ts';
  const remainingHash = 'd8783209afd705f9aecfc17c001564ccd953a5569c5fbba94da2754a3b736369';
  const remaining = ledger.sources.common.testFiles.find(item => item.path === remainingPath);
  const remainingLegacy = group?.legacy.find(item => item.path === remainingPath);
  const addressBrowserId = 'CommonLib postcode service exposes the ready state and formats the successful response';
  assert.deepEqual([remaining?.sourceSpecSha256, remaining?.caseInventory, remaining?.disposition],
    [remainingHash, { active: 11, skipped: 0 }, 'partial']);
  assert.equal(remainingLegacy?.sourceSpecSha256, remainingHash);
  assert.deepEqual(remainingLegacy?.caseInventory, { active: 11, skipped: 0 });
  assert.deepEqual(remainingLegacy?.scenarios, ['address service formats a successful postcode response']);
  assert.equal(remainingLegacy?.caseMappings?.[0]?.sourceLine, 20);
  assert.equal(remainingLegacy?.caseMappings?.[0]?.status, 'mapped');
  assert.equal(remainingLegacy?.caseMappings?.[0]?.coreIds?.[0]?.title, addressBrowserId);
  assert.match(remainingLegacy?.caseMappings?.[0]?.note ?? '', /exact CommonLib two-address response.*visible ready state/i);
  assert.ok(inventory.browser.required.some(item => item.projectName === 'chromium'
    && item.title === addressBrowserId && item.file === 'tests/browser/address/address.spec.mjs'));
  assert.ok(mapping.features.some(item => item.contracts.browser?.some(({ title }) => title === addressBrowserId)));
  assert.ok(group?.core.some(item => item.lane === 'browser' && item.id.title === addressBrowserId));
  const expected = [
    ['projects/exui-common-lib/src/lib/components/write-address/write-address.component.spec.ts', 'cc4818707669545514b0ffad38a0a60b407386039232a5f2eb75904769e51c8e', 11, 'mapped'],
    ['projects/exui-common-lib/src/lib/components/write-address-inputs/write-address-inputs.component.spec.ts', 'db127c4bf814f80ccb7a6a3623896c9f32ddee93ae8875e765dd06560db19fbf', 2, 'mapped'],
    ['projects/exui-common-lib/src/lib/services/address/address.service.spec.ts', 'a47660f8808a8fe5cc5d1ff951fbbb3482a55f53754e92a72782c9bf47f02fa9', 9, 'partial'],
  ];
  for (const [path, sha256, active, disposition] of expected) {
    const record = ledger.sources.common.testFiles.find(item => item.path === path);
    const legacy = group?.legacy.find(item => item.path === path);
    assert.equal(record?.sourceSpecSha256, sha256, String(path));
    assert.deepEqual(record?.caseInventory, { active, skipped: 0 }, String(path));
    assert.equal(record?.disposition, disposition, `${path}: aggregate disposition matches its per-case crosswalk`);
    assert.equal(legacy?.sourceSpecSha256, sha256, String(path));
    assert.equal(legacy?.caseInventory?.active, active, String(path));
  }
  const coreHas = title => group?.core.some(ref => ref.id === title || ref.id.title === title);
  assert.ok(coreHas('address lookup uses the external endpoint and writes the selected public model'));
  assert.ok(coreHas('blank postcode shows an error without issuing a lookup'));
  assert.ok(coreHas('manual international entry updates the form and switches country and postcode fields'));
  const servicePath = 'projects/exui-common-lib/src/lib/services/address/address.service.spec.ts';
  const sourceScenarios = [
    'should be created with all the dependencies',
    'should return least one addresses from a given postcode',
    'should return all addresses from a given postcode location',
    'should return addresses with either addressLine1 or addressLine2 populated',
    'should return addresses without null or undefined values ',
    'should return addresses with postcode value',
    'should shift address lines above when there is no address line 1',
    'should expect both addressLine1 and addressLine2 populated',
    'should expect addressLine1 and addressLine2 to be in capital case'
  ];
  const serviceMappings = [
    ['mapped', 'CommonLib AddressService postcode transport preserves the 503 response for a postcode lookup caller'],
    ['mapped', 'Address lookup migration contract preserves every postcode result in service order while normalizing each record'],
    ['mapped', 'CommonLib AddressService postcode transport returns all 20 postcode lookup records in response order'],
    ['mapped', 'Address lookup migration contract preserves every postcode result in service order while normalizing each record'],
    ['mapped', 'Address lookup migration contract shifts remaining lines upward and removes null or empty source fields'],
    ['mapped', 'Address lookup migration contract preserves every postcode result in service order while normalizing each record'],
    ['mapped', 'Address lookup migration contract shifts remaining lines upward and removes null or empty source fields'],
    ['mapped', 'Address lookup migration contract preserves every postcode result in service order while normalizing each record'],
    ['unmapped', null]
  ];
  const serviceSource = ledger.sources.common.testFiles.find(item => item.path === servicePath);
  const serviceLegacy = group?.legacy.find(item => item.path === servicePath);
  assert.deepEqual(serviceSource?.scenarios, sourceScenarios);
  assert.deepEqual(serviceLegacy?.scenarios, sourceScenarios);
  assert.deepEqual(serviceLegacy?.caseMappings?.map(({ sourceScenario, status, coreIds }) => [sourceScenario, status, coreIds[0] ?? null]),
    sourceScenarios.map((scenario, index) => [scenario, serviceMappings[index][0], serviceMappings[index][1]]));
  assert.deepEqual(Object.fromEntries(['mapped', 'partial', 'unmapped'].map(status =>
    [status, serviceLegacy?.caseMappings?.filter(item => item.status === status).length])),
  { mapped: 8, partial: 0, unmapped: 1 });
  for (const [, id] of serviceMappings) {
    if (!id) continue;
    assert.ok(inventory.editorUnit.required.includes(id), `required Core AddressService contract exists: ${id}`);
    assert.ok(group?.core.some(ref => ref.lane === 'editorUnit' && ref.id === id), `crosswalk references Core contract: ${id}`);
  }
  assert.ok(serviceLegacy?.caseMappings?.at(-1)?.note.includes('returns a function'));
  assert.ok(serviceLegacy?.caseMappings?.[0]?.note.includes('TestBed injector registration'));
  assert.deepEqual([serviceLegacy?.caseMappings?.[0]?.sourceLine, serviceLegacy?.caseMappings?.[2]?.sourceLine], [31, 40]);
  assert.ok(serviceLegacy?.caseMappings?.[2]?.note.includes('20 synthetic DPA records'));
  const requiredSpecs = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const addressFeature = mapping.features.find(item => item.feature === 'Address lookup');
  for (const [, id] of [serviceMappings[0], serviceMappings[2]]) {
    assert.ok(requiredSpecs.includes(id) && addressFeature?.contracts.editorUnit.includes(id), id);
  }
  const welshId = 'Address lookup migration contract preserves RD06 address lines and the Welsh country name';
  assert.ok(inventory.editorUnit.required.includes(welshId));
  assert.ok(group?.core.some(ref => ref.lane === 'editorUnit' && ref.id === welshId));
  assert.ok(!serviceLegacy?.caseMappings?.some(item => item.coreIds.includes(welshId)), 'Welsh output is supplementary evidence, not a source AddressService scenario');
  assert.ok(group?.entryPoints.includes('@hmcts/rpx-xui-core-lib/case/editor-source'));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
  assert.ok(group?.gaps.some(gap => /live provider behavior, consuming-application integration/.test(gap)));
  assert.ok(group?.gaps.some(gap => /capitalization assertion is defective/.test(gap)));
  assert.ok(group?.gaps.some(gap => /errorsPresent/.test(gap)));
  assert.ok(!group?.gaps.some(gap => /line-shifting behavior.*not claimed/.test(gap)));
});

test('CommonLib primitive component source scenarios retain pinned per-case Core dispositions', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'commonlib-primitives-rendered-parity');
  /** @type {[string, string, number][]} */
  const expected = [
    ['e2e/src/primitives.spec.ts', '487a1144acea5a96c53d9f135fba075677c795e29794d83ed0858bc75d89d124', 10],
    ['e2e/src/extended-coverage.spec.ts', '1d9f7f88f746c0beffcc9732a6ebd09b148178bc7ac728d9a45930160e9cfefb', 5],
    ['e2e/src/remaining-component-contracts.spec.ts', 'd12af9a4fdecba535c619f9aeaf04de32a455386271d738e8a71b59b7e91ef66', 4],
  ];

  for (const [path, hash, active] of expected) {
    const source = ledger.sources.common.testFiles.find(item => item.path === path);
    const legacy = group?.legacy.find(item => item.path === path);
    assert.equal(source?.sourceSpecSha256, hash, path);
    assert.deepEqual(source?.caseInventory, { active, skipped: 0 }, path);
    assert.equal(legacy?.sourceSpecSha256, hash, path);
    assert.equal(legacy?.caseMappings.length, active, path);
    assert.deepEqual(legacy.caseMappings.map(item => item.sourceScenario), legacy.scenarios, path);
  }

  const mappings = group.legacy.flatMap(source => source.caseMappings);
  assert.equal(mappings.length, 19);
  assert.equal(mappings.filter(item => item.status === 'mapped').length, 19);
  assert.ok(mappings.every(item => item.coreIds.length > 0));
  const identityBack = mappings.find(item => item.sourceScenario === 'toggles identity visibility and emits the main-wrapper back event');
  const identityBackId = {
    projectName: 'chromium',
    title: 'event-only back and configured wrapper action count each pointer activation once',
    feature: 'hmcts-main-wrapper',
    file: 'tests/browser/hmcts-main-wrapper/hmcts-main-wrapper.spec.mjs',
  };
  assert.deepEqual([identityBack?.sourceLine, identityBack?.status, identityBack?.coreIds], [95, 'mapped', [identityBackId.title]]);
  assert.deepEqual(group.core.filter(ref => ref.lane === 'browser' && ref.id.title === identityBackId.title), [{ lane: 'browser', id: identityBackId }]);
  assert.deepEqual(inventory.browser.required.filter(item => item.title === identityBackId.title), [identityBackId]);
  assert.ok(group.evidence.includes('https://github.com/hmcts/rpx-xui-common-lib/blob/6451c0abbc0bfc692dc95cd07c1e4b95877c3033/e2e/src/primitives.spec.ts#L95-L104'));
  const pagination = mappings.find(item => item.sourceScenario === 'supports next, previous, last, bounds correction, and display toggling');
  const paginationId = {
    projectName: 'chromium',
    title: 'HMCTS pagination keeps its page when displays toggle and corrects it after the list shrinks',
    feature: 'pagination',
    file: 'tests/browser/pagination/pagination.spec.mjs',
  };
  assert.deepEqual([pagination?.sourceLine, pagination?.status, pagination?.coreIds], [118, 'mapped', [paginationId.title]]);
  assert.deepEqual(group.core.filter(ref => ref.lane === 'browser' && ref.id.title === paginationId.title), [{ lane: 'browser', id: paginationId }]);
  assert.deepEqual(inventory.browser.required.filter(item => item.title === paginationId.title), [paginationId]);
  assert.ok(group.evidence.includes('https://github.com/hmcts/rpx-xui-common-lib/blob/6451c0abbc0bfc692dc95cd07c1e4b95877c3033/e2e/src/primitives.spec.ts#L118-L151'));
  const directWorkType = mappings.find(item => item.sourceScenario === 'exercises SearchWorkType directly rather than only through FindWorkType');
  const directWorkTypeId = {
    projectName: 'chromium',
    title: 'work-type search cancels a stale request and keeps the latest result',
    feature: 'commonlib-task-contracts',
    file: 'tests/browser/common-task-contracts/common-task-contracts.spec.mjs',
  };
  assert.deepEqual([directWorkType?.sourceLine, directWorkType?.status, directWorkType?.coreIds], [36, 'mapped', [directWorkTypeId.title]]);
  assert.deepEqual(group.core.filter(ref => ref.lane === 'browser' && ref.id.title === directWorkTypeId.title), [{ lane: 'browser', id: directWorkTypeId }]);
  assert.deepEqual(inventory.browser.required.filter(item => item.title === directWorkTypeId.title), [directWorkTypeId]);
  assert.ok(group.evidence.includes('https://github.com/hmcts/rpx-xui-common-lib/blob/6451c0abbc0bfc692dc95cd07c1e4b95877c3033/e2e/src/remaining-component-contracts.spec.ts#L36-L46'));
  const combinedForm = mappings.find(item => item.sourceScenario === 'binds parent form values, preserves edits, and selects checkbox and radio options');
  const combinedFormId = 'combined notes checkbox and radio edits preserve the full parent form value';
  assert.deepEqual([combinedForm?.sourceLine, combinedForm?.status, combinedForm?.coreIds], [10, 'mapped', [combinedFormId]]);
  assert.ok(group.core.some(ref => ref.lane === 'browser' && ref.id.title === combinedFormId));
  const currentPrimitives = ledger.sources.common.sourceOverlays
    .find(item => item.revision === '6451c0abbc0bfc692dc95cd07c1e4b95877c3033')
    ?.testFiles.find(item => item.path === 'e2e/src/primitives.spec.ts');
  assert.deepEqual([currentPrimitives?.sourceSpecSha256, currentPrimitives?.caseInventory, currentPrimitives?.disposition], [
    '487a1144acea5a96c53d9f135fba075677c795e29794d83ed0858bc75d89d124', { active: 10, skipped: 0 }, 'mapped'
  ]);
  const replacement = mappings.find(item => item.sourceScenario === 'replacing a radio selection updates the parent control without changing other values');
  assert.equal(replacement?.status, 'mapped');
  assert.deepEqual(replacement?.coreIds, ['radio replacement preserves sibling request values in the parent form']);
  assert.ok(group.core.some(ref => ref.lane === 'browser' && ref.id.title === 'radio replacement preserves sibling request values in the parent form'));
  const preservedEdit = mappings.find(item => item.sourceScenario === 'clears supplied errors without losing edits and re-enables a disabled control');
  assert.equal(preservedEdit?.sourceLine, 44);
  assert.equal(preservedEdit?.status, 'mapped');
  assert.ok(preservedEdit?.coreIds.includes('textarea edits survive supplied errors appearing and clearing'));
  assert.ok(preservedEdit?.coreIds.includes('disabled text input can be re-enabled and edited without losing the supplied-error edit'));
  assert.ok(group.core.some(ref => ref.lane === 'browser' && ref.id.title === 'textarea edits survive supplied errors appearing and clearing'));
  assert.ok(group.core.some(ref => ref.lane === 'browser' && ref.id.title === 'disabled text input can be re-enabled and edited without losing the supplied-error edit'));
  const configuredErrors = mappings.find(item => item.sourceScenario === 'renders each supplied error against its configured control id');
  const configuredErrorsId = {
    projectName: 'chromium',
    title: 'configured supplied errors render against their target ids with their configured messages',
    feature: 'gov-controls',
    file: 'tests/browser/gov-controls/gov-controls.spec.mjs',
  };
  assert.deepEqual([configuredErrors?.sourceLine, configuredErrors?.status, configuredErrors?.coreIds], [
    60,
    'mapped',
    [
      'textarea instances have unique existing hint and error targets',
      'radio group error descriptions follow the rendered error message state',
      configuredErrorsId.title,
    ],
  ]);
  assert.deepEqual(group.core.filter(ref => ref.lane === 'browser' && ref.id.title === configuredErrorsId.title), [{ lane: 'browser', id: configuredErrorsId }]);
  assert.deepEqual(inventory.browser.required.filter(item => item.title === configuredErrorsId.title), [configuredErrorsId]);
  assert.deepEqual(mapping.features.find(item => item.feature === 'CommonLib GOV.UK form controls')?.contracts.browser.filter(item => item.title === configuredErrorsId.title), [
    { projectName: 'chromium', title: configuredErrorsId.title, feature: 'gov-controls' },
  ]);
  const extended = group.legacy.find(item => item.path === 'e2e/src/extended-coverage.spec.ts');
  assert.equal(extended?.runner, 'Playwright Chromium at pinned CommonLib commit 6451c0abbc0bfc692dc95cd07c1e4b95877c3033');
  const checkbox = extended?.caseMappings.find(item => item.sourceScenario === 'preserves checkbox insertion order, removes only unchecked values and clears every selection');
  const checkboxId = { projectName: 'chromium', title: 'GOV.UK checkbox options preserve insertion order and remove only the unchecked value', feature: 'gov-controls', file: 'tests/browser/gov-controls/gov-controls.spec.mjs' };
  assert.deepEqual([checkbox?.sourceLine, checkbox?.status, checkbox?.coreIds], [24, 'mapped', [checkboxId.title]]);
  assert.deepEqual(group.core.filter(ref => ref.lane === 'browser' && ref.id.title === checkboxId.title), [{ lane: 'browser', id: checkboxId }]);
  assert.deepEqual(inventory.browser.required.filter(item => item.title === checkboxId.title), [checkboxId]);
  const primitiveFeature = mapping.features.find(item => item.feature === 'commonlib-primitives-parity');
  assert.deepEqual(primitiveFeature?.contracts.browser.filter(item => item.title === checkboxId.title), [checkboxId]);
  const search = extended?.caseMappings.find(item => item.sourceScenario === 'filters service autocomplete options and records the selected service');
  const searchFeatureId = { projectName: 'chromium', title: 'service search preserves a preselected service and appends the pointer-selected option' };
  const searchId = { ...searchFeatureId, feature: 'filter-renderers', file: 'tests/browser/service-selection/service-selection.spec.mjs' };
  assert.deepEqual([search?.sourceLine, search?.status, search?.coreIds], [55, 'mapped', [searchId.title]]);
  assert.deepEqual(group.core.filter(ref => ref.lane === 'browser' && ref.id.title === searchId.title), [{ lane: 'browser', id: searchId }]);
  assert.deepEqual(inventory.browser.required.filter(item => item.title === searchId.title), [searchId]);
  const filterRenderers = mapping.features.find(item => item.feature === 'Filter renderers');
  assert.deepEqual(filterRenderers?.contracts.browser.filter(item => item.title === searchId.title), [searchFeatureId]);
  const address = mappings.find(item => item.sourceScenario === 'renders UK address-input validation and switches to the international contract');
  const addressId = { projectName: 'chromium', title: 'manual address input errors follow the selected UK or international mode', feature: 'address', file: 'tests/browser/address/address.spec.mjs' };
  assert.deepEqual([address?.sourceLine, address?.status, address?.coreIds], [82, 'mapped', [addressId.title]]);
  assert.ok(group.core.some(ref => ref.lane === 'browser' && ref.id.title === addressId.title));
  assert.ok(inventory.browser.required.some(item => item.projectName === addressId.projectName && item.title === addressId.title && item.file === addressId.file && item.feature === addressId.feature));
  assert.match(address?.note ?? '', /MO registration wiring.*consumer acceptance remain open/);
  assert.equal(group.consumerAcceptance, 'pending');
  const terms = group.legacy.find(item => item.path === 'e2e/src/remaining-component-contracts.spec.ts');
  assert.equal(terms?.runner, 'Playwright Chromium at pinned CommonLib commit 6451c0abbc0bfc692dc95cd07c1e4b95877c3033');
  const termsCases = [
    { sourceLine: 6, sourceScenario: 'isolates the HTML terms display and sanitises executable markup', title: 'terms display renders sanitized HTML and excludes unsafe attributes' },
    { sourceLine: 15, sourceScenario: 'isolates the plain and unsupported terms display variants', title: 'terms display treats plain text as text and handles unsupported MIME types' }
  ];
  for (const { sourceLine, sourceScenario, title } of termsCases) {
    const item = terms?.caseMappings.find(candidate => candidate.sourceScenario === sourceScenario);
    assert.deepEqual([item?.sourceLine, item?.status, item?.coreIds], [sourceLine, 'mapped', [title]]);
    const featureId = { projectName: 'chromium', title, feature: 'terms-display' };
    const id = { ...featureId, file: 'tests/browser/terms-display/terms-display.spec.mjs' };
    assert.deepEqual(group.core.filter(ref => ref.lane === 'browser' && ref.id.title === title), [{ lane: 'browser', id }]);
    assert.deepEqual(inventory.browser.required.filter(candidate => candidate.title === title), [id]);
    const feature = mapping.features.find(item => item.feature === 'Terms display');
    assert.deepEqual(feature?.contracts.browser.filter(candidate => candidate.title === title), [featureId]);
  }
  assert.ok(group.entryPoints.includes('@hmcts/rpx-xui-core-lib/terms/display'));
  assert.ok(group.gaps.some(gap => /Source route isolation and real consumer terms wiring remain unverified/.test(gap)));
});

test('CommonLib user-management e2e crosswalk retains exact cases and owner-gates redesign gaps', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'common-user-management-e2e-parity');
  const path = 'e2e/src/user-management.spec.ts';
  const record = ledger.sources.common.testFiles.find(item => item.path === path);
  const legacy = group?.legacy.find(item => item.path === path);
  const sourceHash = '4b35d28eff0d1e802ecccf733c374401716ed780edb7a3e55cff37f176323485';
  const sourceScenarios = [
    'user list pages to the fifty-first user with exact bounds',
    'selecting a user emits its exact record and navigates to its demo route',
    'selecting the first user updates the detail view and emits the selected record',
    'details show only granted permissions and respect action visibility inputs',
    'pending invitation explains resend restrictions and hides permissions',
    'repeated native suspend actions emit only the newly selected user in order',
    'recreated suspend action emits the current user once on Space',
    'repeated native reinvite actions emit once each without suspending a user',
    'suspend emits the exact user once on click',
    'reinvite emits the exact user once on click',
    'suspend emits the exact user once on Enter',
    'reinvite emits the exact user once on Enter',
    'suspend emits the exact user once on Space',
    'reinvite emits the exact user once on Space'
  ];
  assert.equal(record?.disposition, 'mapped');
  assert.equal(record?.sourceSpecSha256, sourceHash);
  assert.deepEqual(record?.caseInventory, { active: 14, skipped: 0 });
  assert.deepEqual(record?.scenarios, sourceScenarios);
  assert.equal(legacy?.sourceSpecSha256, sourceHash);
  assert.deepEqual(legacy?.caseInventory, { active: 14, skipped: 0 });
  assert.deepEqual(legacy?.scenarios, sourceScenarios);
  assert.equal(group?.disposition, 'redesign');
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
  assert.ok(!group?.gaps.some(gap => /51st user and navigating/.test(gap)));
  assert.ok(group?.core.some(ref => ref.id?.title === 'details show only granted permissions and respect action visibility inputs'));
  assert.ok(group?.scenarioMappings.some(item => item.legacy === 'details show only granted permissions and respect action visibility inputs'
    && item.core.id.title === 'details show only granted permissions and respect action visibility inputs'
    && item.status === 'mapped'));
  assert.ok(group?.core.some(ref => ref.id?.title === 'user list pages to the fifty-first user with exact bounds'));
  assert.ok(group?.core.some(ref => ref.id?.title === 'selecting the fifty-first user navigates to and renders that user’s details'));
  assert.ok(group?.core.some(ref => ref.id?.title === 'selecting the first user navigates to and renders that user’s details'));
  assert.ok(group?.core.some(ref => ref.id?.title === 'user details route restores the selected record on direct entry'));
  assert.ok(group?.core.some(ref => ref.id?.title === 'changing the details route to an unknown user clears the previous record'));
  assert.ok(group?.scenarioMappings.some(item => item.legacy === 'selecting a user emits its exact record and navigates to its demo route'
    && item.core.id.title === 'selecting the fifty-first user navigates to and renders that user’s details'
    && item.status === 'mapped'));
  assert.ok(group?.scenarioMappings.some(item => item.legacy === 'selecting the first user updates the detail view and emits the selected record'
    && item.core.id.title === 'selecting the first user navigates to and renders that user’s details'
    && item.status === 'mapped'));
  assert.ok(group?.core.some(ref => ref.id?.title === 'pending invitation explains resend restrictions and hides permissions'));
  assert.ok(group?.core.some(ref => ref.id?.title === 'repeated native suspend actions emit only the newly selected user in order'));
  assert.ok(group?.core.some(ref => ref.id?.title === 'recreated suspend action emits the current user once on Space'));
  assert.ok(group?.core.some(ref => ref.id?.title === 'repeated native reinvite actions emit once each without suspending a user'));
});

test('CommonLib selected-case crosswalk maps all 23 pinned scenarios to registered Core evidence', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const contracts = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const featureMap = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  const path = 'projects/exui-common-lib/src/lib/components/selected-case/selected-case.component.spec.ts';
  const sourceCommit = '880125eec3a561ba5e4938a4fed8a6077688fb0e';
  const hash = '099b7fa50fdf26da57af4f3d3a63cd7cdcddc1c4222334fe68c8ea36ff906bf9';
  const sourceCases = [
    'should create',
    'should see page elements',
    'should track by user id',
    'should deselect',
    'remove case is toggled off',
    'case cannot be removed',
    'case can be removed',
    'case cannot be cancelled',
    'case can be cancelled',
    'checking for isToBeRemoved',
    'should display Remove link to already shared user',
    'should display Cancel link to pending unshare user',
    'should call onCancel when when html link cancel clicked',
    'should display Cancel link to pending share user',
    'should call onRemove when when html link Remove clicked',
    'should display label to be added for pending share user',
    'should display label to be Removed for pending unshare user',
    'should show "All users with access to this case" when a user is added to the case',
    'should show "No users currently have access to this case" when no user is assigned to the case',
    'should show "No users currently have access to this case" when all users are to be removed',
    'should return a combined and sorted array',
    'should set the correct id when pending',
    'should set the correct id when not pending'
  ];
  const group = ledger.groups.find(item => item.id === 'common-selected-case-scenario-parity');
  const source = ledger.sources.common.testFiles.find(item => item.path === path);
  const mappings = group?.scenarioMappings ?? [];
  const featureContracts = featureMap.features.flatMap(feature => Object.entries(feature.contracts ?? {}).flatMap(([lane, ids]) =>
    (ids ?? []).map(id => ({ lane, id: typeof id === 'object' ? id : { title: id } }))));

  const overlay = ledger.sources.common.sourceOverlays.find(item => item.revision === '1594ec65f6262368fb7e013c773961dd59aecf81')
    ?.testFiles.find(item => item.path === path);
  assert.deepEqual([source?.disposition, overlay?.disposition, overlay?.sourceSpecSha256], ['mapped', 'mapped', hash]);
  assert.deepEqual(overlay?.caseInventory, { active: 23, skipped: 0 });
  assert.equal(source?.sourceSpecSha256, hash);
  assert.deepEqual(source?.caseInventory, { active: 23, skipped: 0 });
  assert.equal(group?.legacy[0]?.sourceSpecSha256, hash);
  assert.deepEqual(group?.legacy[0]?.caseInventory, { active: 23, skipped: 0 });
  assert.deepEqual(group?.legacy[0]?.scenarios, sourceCases);
  assert.equal(mappings.length, 23);
  assert.deepEqual(mappings.map(item => item.legacy), sourceCases);
  assert.ok(mappings.every(item => item.sourcePath === path && item.sourceCommit === sourceCommit && item.status === 'mapped'));
  assert.equal(mappings.find(item => item.legacy === 'case cannot be cancelled')?.core.id,
    'selected case canCancel allows cancelling a pending unshare');
  assert.match(mappings.find(item => item.legacy === 'case cannot be cancelled')?.note ?? '',
    /test title says cannot be cancelled.*assertion expects true for a pending unshare/i);
  assert.equal(mappings.find(item => item.legacy === 'case can be cancelled')?.core.id,
    'selected case canCancel allows cancelling a pending share');
  for (const mapping of mappings) {
    const { lane, id } = mapping.core;
    assert.ok(group.core.some(item => item.lane === lane && item.id === id),
      `Core evidence is included in the group: ${mapping.legacy}`);
    assert.ok(contracts[lane]?.required?.includes(id), `Core evidence is required: ${mapping.legacy}`);
    assert.ok(featureContracts.some(item => item.lane === lane && item.id.title === id),
      `Core evidence is in the feature map: ${mapping.legacy}`);
  }
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
  assert.ok(group?.gaps.some(gap => /Synthetic Core tests do not establish consumer imports\/provider wiring, backend persistence, deployed journeys or human accessibility acceptance/i.test(gap)));
});

test('CommonLib Advanced Filter source cases map to exact required browser IDs with session work kept separate', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const source = ledger.sources.common.testFiles.find(item => item.path === 'e2e/src/advanced-filter.spec.ts');
  const group = ledger.groups.find(item => item.id === 'common-advanced-filter-rendered-parity');
  const sourceScenarios = group?.legacy[0].scenarios ?? [];
  const mappings = group?.scenarioMappings ?? [];
  assert.equal(source?.disposition, 'mapped');
  assert.equal(source?.sourceSpecSha256, '9204bd58b03bffb4e885257e5b550d43c4f7a3bb24924d58f6992730ef762511');
  assert.deepEqual(source?.caseInventory, { active: 12, skipped: 0 });
  assert.equal(sourceScenarios.length, 12);
  assert.deepEqual(mappings.map(item => item.legacy), sourceScenarios);
  assert.ok(mappings.some(item => item.legacy === 'conditional detail is shown only while its controlling radio enables it'
    && item.core.id === 'advanced filter conditional detail follows its controlling radio visibility'));
  assert.ok(mappings.some(item => item.legacy === 'conditional detail persists with its controlling value after submission'
    && item.core.id === 'advanced filter conditional submission persists its controlling value with the detail'));
  for (const [source, contract] of [
    ['advanced filter — exceeding one selected category displays an error and blocks persistence until corrected', 'advanced filter maximum selection reports a field error and does not persist invalid values'],
    ['advanced filter — required text and email reject empty and malformed values before persisting valid input', 'advanced filter required text and email reject invalid input before saving valid values'],
    ['advanced filter — grouped skills are sorted and filtered by the selected service', 'advanced filter grouped skills are restricted to the selected service'],
    ['advanced filter — local settings reload for the same owner hash and reject another owner in the same context', 'advanced filter local persistence is isolated when the owner changes'],
    ['advanced filter — conditional requiredness emits an error and blocks persistence until corrected or hidden', 'advanced filter conditional detail becomes required only when enabled'],
  ]) {
    const mapping = mappings.find(item => item.legacy === source);
    assert.equal(mapping?.core.id, contract, source);
    assert.ok(!mapping?.coverage?.includes('partial'), `${source} should have no stale partial marker`);
  }
  const session = mappings.find(item => item.legacy === 'session settings reload while another session or key inherits nothing');
  assert.ok(!session?.coverage?.includes('partial'));
  assert.ok(!group?.gaps.some(gap => /alternate key and independent context/.test(gap)));
  assert.match(group?.rationale ?? '', /text\/email contract also checks an empty submission, correction of the name while the email remains invalid, blocked persistence and both values restored after reload/);
  assert.ok(!group?.gaps.some(gap => /text\/email/.test(gap)));
  for (const mapping of mappings) {
    assert.ok(inventory.browser.required.some(item => item.title === mapping.core.id), mapping.legacy);
  }
});

test('CommonLib GenericFilter person showCondition maps to its exact required rendered Core contract', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const sourcePath = 'projects/exui-common-lib/src/lib/components/generic-filter/generic-filter.component.spec.ts';
  const scenario = 'should correctly set field to hidden when condition met';
  const contract = 'CommonLib showCondition hides a find-person field until its controlling radio is selected';
  const group = ledger.groups.find(item => item.id === 'common-generic-filter-person-reset-conditions');
  const source = group?.legacy.find(item => item.path === sourcePath);
  const row = source?.caseMappings.find(item => item.sourceScenario === scenario);
  const serviceIndicator = ledger.groups.find(item => item.id === 'common-generic-filter-service-indicator')
    ?.legacy.find(item => item.path === sourcePath)?.caseMappings[0];
  const feature = mapping.features.find(item => item.feature === 'Generic Filter');

  assert.equal(source?.sourceSpecSha256, '77ca40d930d7a266297fde5a6cb7a9a03f14d4478dde825775c20daa0420a9dd');
  assert.deepEqual(source?.caseInventory, { active: 25, skipped: 1 });
  assert.deepEqual([row?.sourceLine, row?.status, row?.coreIds], [330, 'mapped', [contract]]);
  assert.ok(group?.core.some(item => item.lane === 'browser' && item.id.projectName === 'chromium' && item.id.title === contract));
  assert.ok(inventory.browser.required.some(item => item.projectName === 'chromium' && item.title === contract));
  assert.ok(feature?.contracts.browser.some(item => item.projectName === 'chromium' && item.title === contract));
  const serviceTitle = 'Generic Filter location input requires a service and clears its warning after selection';
  const stateTitle = 'location input marks a service missing when none is selected';
  assert.deepEqual([serviceIndicator?.sourceScenario, serviceIndicator?.sourceLine, serviceIndicator?.status, serviceIndicator?.coreIds],
    ['should call the inputchanged function and set isSelectedService', 564, 'mapped', [serviceTitle, stateTitle]]);
  const indicatorGroup = ledger.groups.find(item => item.id === 'common-generic-filter-service-indicator');
  assert.ok(indicatorGroup?.core.some(item => item.lane === 'browser' && item.id.projectName === 'chromium' && item.id.title === serviceTitle));
  assert.ok(indicatorGroup?.core.some(item => item.lane === 'unit' && item.id === stateTitle));
  assert.ok(inventory.browser.required.some(item => item.projectName === 'chromium' && item.title === serviceTitle));
  assert.ok(inventory.unit.required.includes(stateTitle));
  assert.ok(feature?.contracts.browser.some(item => item.projectName === 'chromium' && item.title === serviceTitle));
  assert.ok(feature?.contracts.unit.includes(stateTitle));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('CommonLib GenericFilter accounts for 25 active source cases and its skipped location case', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const path = 'projects/exui-common-lib/src/lib/components/generic-filter/generic-filter.component.spec.ts';
  const source = ledger.sources.common.testFiles.find(item => item.path === path);
  const rows = ledger.groups.flatMap(group => group.legacy
    .filter(item => item.path === path)
    .flatMap(item => item.caseMappings ?? []));
  assert.equal(source?.sourceSpecSha256, '77ca40d930d7a266297fde5a6cb7a9a03f14d4478dde825775c20daa0420a9dd');
  assert.deepEqual(source?.caseInventory, { active: 25, skipped: 1 });
  assert.equal(source?.disposition, 'mapped');
  assert.deepEqual(rows.map(item => item.sourceLine).sort((a, b) => a - b),
    [139, 159, 191, 210, 218, 224, 314, 330, 343, 354, 369, 377, 399, 405, 469, 484,
      564, 659, 667, 672, 677, 735, 741, 806, 813]);
  assert.ok(rows.every(item => item.status === 'mapped'));
  assert.ok(!rows.some(item => item.sourceLine === 557));
  assert.notEqual(rows.find(item => item.sourceLine === 672)?.sourceScenario,
    rows.find(item => item.sourceLine === 677)?.sourceScenario);
  assert.ok(inventory.browser.required.some(item => item.title ===
    'CommonLib source-shaped Generic Filter renders three field types and persists their session values'));
  assert.ok(inventory.unit.required.includes('CommonLib source-shaped grouped skills sort every, single and multiple service result'));
});

test('Toolkit CaseEditDataService source cases map to direct required Core Editor contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/commons/case-edit-data/case-edit-data.service.spec.ts';
  const sourceHash = '7af8516a6c21f0ac01f96fc52e78d355016e95b47479bf5e1b123c602d8da064';
  const sourceCases = [
    'setCaseTitle should update title',
    'setCaseEventTriggerName should update eventTriggerName',
    'setFormValidationErrors should update formValidationErrors',
    'addFormValidationError should update formValidationErrors',
    'setTriggerSubmitEvent should update triggerSubmitEvent',
    'clearFormValidationErrors should clear formValidationErrors'
  ];
  const expectedCore = [
    'CaseEditDataService Toolkit parity publishes the case title through the observable',
    'CaseEditDataService Toolkit parity publishes the event trigger name through the observable',
    'CaseEditDataService Toolkit parity publishes the supplied form validation errors',
    'CaseEditDataService Toolkit parity adds a form validation error to the initially empty collection',
    'CaseEditDataService Toolkit parity publishes the trigger submit event state',
    'CaseEditDataService Toolkit parity clears previously published form validation errors'
  ];
  const source = ledger.sources.toolkit.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'toolkit-case-edit-data-service-parity');
  assert.equal(source?.disposition, 'mapped');
  assert.equal(source?.sourceSpecSha256, sourceHash);
  assert.deepEqual(source?.caseInventory, { active: 6, skipped: 0 });
  assert.deepEqual(source?.scenarios, sourceCases);
  assert.equal(group?.legacy[0].sourceSpecSha256, sourceHash);
  assert.deepEqual(group?.legacy[0].scenarios, sourceCases);
  assert.deepEqual(group?.scenarioMappings.map(item => item.core.id), expectedCore);
  assert.ok(group?.scenarioMappings.every(item => item.status === 'mapped' && item.core.lane === 'editorUnit'));
  assert.ok(group?.owner.acceptance === 'pending' && group.consumerAcceptance === 'pending');
});

test('Toolkit CaseEventCompletion component cases map to direct Core Editor contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/case-editor/case-event-completion/case-event-completion.component.spec.ts';
  const sourceHash = 'd009bf8cfcc819cbde123b6453743351eef1086bab2a7aa4c7054dddb393c3fd';
  const scenarios = ["should create", "should create context and start state machine", "should emit false if there is now no task to complete in session storage", "should set task state"];
  const coreIds = ["Event completion migration contract initialises the state machine and emits only a non-completable result", "Event completion migration contract sets the task state reported by the event completion state machine"];
  const source = ledger.sources.toolkit.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'toolkit-case-event-completion-component-parity');
  assert.deepEqual([source?.disposition, source?.sourceSpecSha256, source?.caseInventory], ['mapped', sourceHash, { active: 4, skipped: 0 }]);
  assert.deepEqual(group?.legacy[0].scenarios, scenarios);
  assert.deepEqual(group?.scenarioMappings.map(item => item.legacy), scenarios);
  assert.deepEqual(group?.scenarioMappings.map(item => item.core.id), [coreIds[0], coreIds[0], coreIds[0], coreIds[1]]);
  for (const id of coreIds) assert.ok(inventory.editorUnit.required.includes(id), `missing Core contract: ${id}`);
});

test('Toolkit reassigned-task component cases map to direct Core Editor contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/case-editor/case-event-completion/components/case-event-completion-task-reassigned/case-event-completion-task-reassigned.component.spec.ts';
  const sourceHash = '39b21dfa760ece3e83a6a387d1ae47b3517766bd5f6fb81d8a9681b0c49ef106';
  const scenarios = ["should display error message task reassigned", "should assign and complete task on continue event", "should  task on continue event", "should unsubscribe subscriptions"];
  const coreIds = ["Case event task reassignment renders a usable reassignment panel after no-caseworker", "Case event task reassignment uses caseworker identity first, reassigns a valid task and releases the lookup on destroy", "Case event task reassignment uses the safe other-user fallback and cannot continue without a task", "Case event task reassignment unsubscribes both lookup streams on destroy"];
  const source = ledger.sources.toolkit.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'toolkit-case-event-completion-reassignment-parity');
  assert.deepEqual([source?.disposition, source?.sourceSpecSha256, source?.caseInventory], ['mapped', sourceHash, { active: 4, skipped: 0 }]);
  assert.deepEqual(group?.legacy[0].scenarios, scenarios);
  assert.deepEqual(group?.scenarioMappings.map(item => item.legacy), scenarios);
  assert.deepEqual(group?.scenarioMappings.map(item => item.core.id), coreIds);
  for (const id of coreIds) assert.ok(inventory.editorUnit.required.includes(id), `missing Core contract: ${id}`);
  assert.ok(group?.gaps.some(gap => /lookup failures or alternate user fallbacks/i.test(gap)));
});

test('Toolkit event-start TaskReassigned case remains owner-gated and is not conflated with event completion', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/event-start/components/task-reassigned/task-reassigned.component.spec.ts';
  const sourceHash = 'ffed5224d64a8635a1ac2fee589c8f4fcd8bfb2589c53846073e43f852ffff7a';
  const scenario = 'should display error message task reassigned';
  const source = ledger.sources.toolkit.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'toolkit-event-start-outcome-rendering');
  const legacy = group?.legacy.find(item => item.path === path);

  assert.deepEqual([source?.disposition, source?.sourceSpecSha256, source?.caseInventory], [
    'owner-gated-divergence', sourceHash, { active: 1, skipped: 0 }
  ]);
  assert.deepEqual(source?.scenarios, [scenario]);
  assert.deepEqual(legacy?.scenarios, [scenario]);
  assert.deepEqual(legacy?.caseMappings, [{
    sourceScenario: scenario,
    sourceLine: 39,
    coreIds: [],
    status: 'owner-gated-divergence',
    note: "The event-start component is not registered or exported at the pinned Toolkit source. Core's same-title assertion is in the distinct case-event-completion flow, so it does not establish this component's behavior or a consumer path."
  }]);
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
  assert.ok(group?.gaps.some(gap => /unregistered event-start TaskReassigned component is retired or needs a consumer-supported implementation/i.test(gap)));
  assert.ok(!legacy?.caseMappings.some(item => item.coreIds.length > 0),
    'the unregistered event-start assertion must not be mapped to the event-completion contract');
});

test('Toolkit SessionError page cases map to separate required Core browser contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/error/session-error-page.component.spec.ts';
  const sourceHash = '8b06a7e54c16413bbc94e3a85c444e3f2f626f18ab042f9908385a657eec60fd';
  const sourceScenarios = ["should render default content", "should render provided input values"];
  const coreTitles = ["session error page renders default content", "session error page renders provided input values"];
  const source = ledger.sources.toolkit.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'toolkit-session-error-page-render-parity');
  assert.deepEqual([source?.disposition, source?.sourceSpecSha256, source?.caseInventory], ['mapped', sourceHash, { active: 2, skipped: 0 }]);
  assert.deepEqual(group?.legacy[0].scenarios, sourceScenarios);
  assert.deepEqual(group?.scenarioMappings.map(item => item.legacy), sourceScenarios);
  assert.deepEqual(group?.scenarioMappings.map(item => item.core.id.title), coreTitles);
  for (const title of coreTitles) assert.ok(inventory.browser.required.some(item => item.title === title), `missing Core browser contract: ${title}`);
});

test('Toolkit CallbackErrorsComponent source cases map to required Core Editor contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/error/callback-errors.component.spec.ts';
  const sourceHash = 'a09ff07b3709522a0a7b012f2fdac2d41e2d4a1a205018554468e93438b29a09';
  const sourceScenarios = [
    'should have ignore warning label if notified about error with warnings but no errors set',
    'should not have ignore warning label if notified about error with warnings and errors set',
    'should not have ignore warning label if notified about callback error and no warnings but errors set',
    'should display callback warnings when warnings get set',
    'should display callback errors when errors get set',
    'should still notify about error details if error with field errors set',
    'should build callback errors context with eventId if available',
    'should handle errors with invalid data',
    'should handle errors with no callbackErrors, callbackWarnings, or field_errors'
  ];
  const coreIds = [
    'Migrated CallbackErrorsComponent Toolkit parity selects the ignore-warning action for warning-only responses',
    'Migrated CallbackErrorsComponent Toolkit parity keeps the continue action when warnings and callback errors are both present',
    'Migrated CallbackErrorsComponent Toolkit parity keeps the continue action for callback errors without warnings',
    'Migrated CallbackErrorsComponent Toolkit parity renders each callback warning in the warning summary',
    'Migrated CallbackErrorsComponent Toolkit parity renders each callback error in the error summary',
    'Migrated CallbackErrorsComponent Toolkit parity emits a non-ignorable context for field errors with empty callback lists',
    'Migrated CallbackErrorsComponent Toolkit parity propagates the event ID from error details',
    'Migrated CallbackErrorsComponent Toolkit parity emits a non-ignorable context for invalid field data without callback messages',
    'Migrated CallbackErrorsComponent Toolkit parity retains an empty response without emitting a callback context'
  ];
  const source = ledger.sources.toolkit.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'toolkit-callback-errors-component-parity');

  assert.deepEqual([source?.disposition, source?.sourceSpecSha256, source?.caseInventory], [
    'mapped', sourceHash, { active: 9, skipped: 0 }
  ]);
  assert.deepEqual(group?.legacy[0].scenarios, sourceScenarios);
  assert.deepEqual(group?.scenarioMappings.map(item => item.legacy), sourceScenarios);
  assert.deepEqual(group?.scenarioMappings.map(item => item.core.id), coreIds);
  for (const id of coreIds) assert.ok(inventory.editorUnit.required.includes(id), `missing Core contract: ${id}`);
  assert.ok(group?.gaps.some(gap => /Core intentionally unsubscribes its component on destroy/i.test(gap)));
});

test('CommonLib lifecycle and session event mappings preserve pinned inventories and limits', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const expected = [
    {
      path: 'e2e/src/lifecycle.spec.ts',
      hash: '3b4a0b5746b6e8926382ab22cb81ec234dc72834948b216e40fa7c2af2c2e1f7',
      count: 17,
      disposition: 'mapped',
      groupId: 'common-lifecycle-message-dismissal',
      mapped: [
        'L1 keyboard dismissal persists only the selected message in the session cookie after reload',
        'L1 dismissing both service messages leaves no visible banners after reload'
      ]
    },
    {
      path: 'e2e/src/service-contract-a.spec.ts',
      hash: '03d3ee2068f359da81d9c583c500a158cb8482f9b7542cbea2885da914c8761b',
      count: 7,
      disposition: 'mapped',
      groupId: 'common-session-service-event-lifecycle',
      mapped: [
        'service-contract-a role service and guard expose allow, all-role, and redirect outcomes',
        'service-contract-a session storage persists, removes after read, and clears synthetic state',
        'service-contract-a session management maps warnings and preserves event order across failure signals',
        'service-contract-a timeout notifications expose countdown boundaries and close prevents later events',
        'service-contract-a analytics uses a synthetic gtag and reports unavailable telemetry without throwing',
        'service-contract-a tag manager emits page and event payloads and safely no-ops after its layer is cleared',
        'service-contract-a LaunchDarkly exposes defaults, synthetic variation, and change notifications'
      ]
    }
  ];

  for (const source of expected) {
    const records = [
      ...ledger.sources.common.testFiles,
      ...ledger.sources.common.sourceOverlays.flatMap(overlay => overlay.testFiles)
    ];
    const record = records.find(item => item.path === source.path && item.sourceSpecSha256 === source.hash);
    const group = ledger.groups.find(item => item.id === source.groupId);
    const legacy = group?.legacy.find(item => item.path === source.path);
    assert.equal(record?.disposition, source.disposition, source.path);
    assert.equal(record?.sourceSpecSha256, source.hash, source.path);
    assert.deepEqual(record?.caseInventory, { active: source.count, skipped: 0 }, source.path);
    assert.equal(legacy?.sourceSpecSha256, source.hash, source.path);
    assert.deepEqual(legacy?.caseInventory, { active: source.count, skipped: 0 }, source.path);
    assert.deepEqual(legacy?.caseMappings.map(item => item.sourceScenario), source.mapped, source.path);
    for (const mappingCase of legacy.caseMappings) {
      for (const id of mappingCase.coreIds) {
        assert.ok(group.core.some(contract => typeof contract.id === 'string' ? contract.id === id : contract.id.title === id), `${source.path}: unmapped Core ID ${id}`);
      }
    }
    for (const contract of group.core) {
      const registered = inventory[contract.lane].required.some(required => typeof contract.id === 'string'
        ? required === contract.id
        : required.projectName === contract.id.projectName && required.title === contract.id.title && required.file === contract.id.file);
      assert.ok(registered, `${source.path}: unknown Core contract ${contract.lane}`);
    }
  }

  const messages = ledger.groups.find(item => item.id === 'common-lifecycle-message-dismissal');
  assert.ok(messages.gaps.some(gap => /thirteen display.*mapped in common-lifecycle-service-message-display/i.test(gap)));
  const display = ledger.groups.find(item => item.id === 'common-lifecycle-service-message-display');
  assert.equal(display?.legacy[0].caseMappings.length, 13);
  assert.equal(display?.legacy[0].caseMappings.filter(item => item.status === 'mapped').length, 13);
  assert.equal(display?.legacy[0].caseMappings.filter(item => item.status === 'partial').length, 0);
  const bilingualScenario = display?.legacy[0].caseMappings.find(item => item.sourceScenario === 'L1 service messages preserve safe bilingual markup and strip unsafe markup');
  const bilingualSpec = readFileSync(new URL('./browser/service-messages/service-messages.spec.mjs', import.meta.url), 'utf8');
  assert.ok(bilingualScenario?.note.includes('English and Welsh strong markup'));
  assert.match(bilingualSpec, /messages\.nth\(0\)\.locator\('h2'\)\.nth\(1\)\.locator\('strong'\)\)\.toHaveText\('gwaith cynnal a chadw'\)/);
  const session = ledger.groups.find(item => item.id === 'common-session-service-event-lifecycle');
  assert.equal(session.legacy[0].caseMappings.length, 7);
  assert.ok(session.legacy[0].caseMappings.every(item => item.status === 'mapped'));
  assert.ok(session.gaps.some(gap => /consumer application provider, route and UI wiring/i.test(gap)));
  assert.ok(session.gaps.some(gap => /real Google Analytics or LaunchDarkly provider behavior/i.test(gap)));
});

test('CommonLib current-source overlay records verified wave-five and template-delta test files', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const overlay = ledger.sources.common.sourceOverlays.find(item => item.revision === '1594ec65f6262368fb7e013c773961dd59aecf81');
  const currentSnapshot = ledger.sources.common.currentSnapshot;
  const expected = new Map([
    ['e2e/src/address.spec.ts', ['0c1598c9812a8c28128d2d9960d7ef2d00b11fe05fe204a3a704672cb298fdea', { active: 6, skipped: 0 }, 'mapped']],
    ['e2e/src/lifecycle.spec.ts', ['3b4a0b5746b6e8926382ab22cb81ec234dc72834948b216e40fa7c2af2c2e1f7', { active: 17, skipped: 0 }, 'mapped']],
    ['projects/exui-common-lib/src/lib/models/person.model.spec.ts', ['4c7290865d36e86c860b16058b335f527c7a539123b2c8404642deed4cfb6322', { active: 10, skipped: 0 }, 'mapped']],
    ['projects/exui-common-lib/src/lib/components/find-person/find-person.component.spec.ts', ['6af8b181e5f1d52bd55464ca1b710f9f0445ec0be2151adeb4817d7478a699d2', { active: 10, skipped: 0 }, 'mapped']],
    ['projects/exui-common-lib/src/lib/services/find-person/find-person.service.spec.ts', ['2890e660fd99d50d16191afb2f705f0db54a6a1b42c6762754dac3f28f23ddb1', { active: 16, skipped: 0 }, 'mapped']],
    ['projects/exui-common-lib/src/lib/components/find-service/find-service.component.spec.ts', ['8a665146925fd109e5971f2eafb0ebd4e52d6e82d09b5a00d792dbd8f17f6177', { active: 16, skipped: 0 }, 'mapped']],
    ['projects/exui-common-lib/src/lib/components/service-messages/service-messages.component.spec.ts', ['39449d1c9a749d928100e5ee42908274d53d9df842a099fd6857c2b88ef99581', { active: 14, skipped: 0 }, 'mapped']],
    ['projects/exui-common-lib/src/lib/components/service-message/service-message.component.spec.ts', ['50b7dd0ea7f99f8507778cbd50b28430ec161af5c4d81334120940d8c21820d5', { active: 3, skipped: 0 }, 'mapped']],
    ['projects/exui-common-lib/src/lib/components/terms-and-conditions/terms-and-conditions.component.spec.ts', ['e24667ad17813a00efb58a6cee42993cacca57e5382ca7574a6b05a47fc3d0d5', { active: 1, skipped: 0 }, 'mapped']],
    ['projects/exui-common-lib/src/lib/directives/safe-html/safe-html.directive.spec.ts', ['cba5ca04ca82efb6eb817f877e42707991b3d0ff017cb3f6bec7931901f59ef7', { active: 2, skipped: 0 }, 'mapped']],
    ['projects/exui-common-lib/src/lib/components/selected-case/selected-case.component.spec.ts', ['099b7fa50fdf26da57af4f3d3a63cd7cdcddc1c4222334fe68c8ea36ff906bf9', { active: 23, skipped: 0 }, 'mapped']],
    ['projects/exui-common-lib/src/lib/components/selected-case-confirm/selected-case-confirm.component.spec.ts', ['d2cb41e834088cfb0464c23b08b30da516b8effaef96b618ffddef0413a86f82', { active: 3, skipped: 0 }, 'mapped']],
    ['projects/exui-common-lib/src/lib/components/user-list/user-list.component.spec.ts', ['5f14b787edbddff4708cda0aee9ba3cb0e33393a7c12718120e1c9ef6beb6846', { active: 2, skipped: 0 }, 'mapped']],
    ['projects/exui-common-lib/src/lib/gov-ui/components/hmcts-primary-navigation/hmcts-primary-navigation.component.spec.ts', ['941f78ca14b4833efd028187cbfb29fd8c7082d19748e0093e829dd988e0b904', { active: 2, skipped: 0 }, 'mapped']],
    ['e2e/accessibility/evidence-integrity.test.cjs', [undefined, undefined, 'supporting']],
    ['e2e/accessibility/report.test.cjs', [undefined, undefined, 'supporting']],
    ['projects/exui-common-lib/tsconfig.spec.json', [undefined, undefined, 'supporting']],
    ['src/tsconfig.spec.json', [undefined, undefined, 'supporting']]
  ]);

  assert.equal(overlay?.note, 'Change-scoped current-source records; this overlay is not a full CommonLib inventory refresh.');
  assert.equal(overlay?.testFiles.length, expected.size);
  assert.deepEqual([
    currentSnapshot?.revision,
    currentSnapshot?.testFileCount,
    currentSnapshot?.pathManifestSha256,
    currentSnapshot?.comparedWithRevision,
    currentSnapshot?.addedTestFiles.length,
    currentSnapshot?.removedTestFiles.length,
    currentSnapshot?.changedTestFiles.length
  ], ['1594ec65f6262368fb7e013c773961dd59aecf81', 120,
    'ac21a9b2c12c8b40428feab141f94da7bc625aaa286ef09a6151f0ac7c568da7',
    'eb3300b6ea5f8a120ca3b72ba5d00cb8593b0d5e', 2, 0, 6]);
  assert.match(currentSnapshot?.note ?? '', /does not claim the other current CommonLib behavior deltas are migrated/i);
  for (const [path, [hash, cases, disposition]] of expected) {
    const source = overlay?.testFiles.find(item => item.path === path);
    assert.deepEqual([source?.sourceSpecSha256, source?.caseInventory, source?.disposition], [hash, cases, disposition], path);
  }

  const selectedConfirmPath = 'projects/exui-common-lib/src/lib/components/selected-case-confirm/selected-case-confirm.component.spec.ts';
  const selectedConfirmGroup = ledger.groups.find(item => item.id === 'common-selected-case-confirm-scenario-parity');
  const selectedConfirm = selectedConfirmGroup?.legacy.find(item => item.path === selectedConfirmPath);
  assert.deepEqual([selectedConfirm?.sourceSpecSha256, selectedConfirm?.caseInventory], [
    'd2cb41e834088cfb0464c23b08b30da516b8effaef96b618ffddef0413a86f82',
    { active: 3, skipped: 0 }
  ]);
  assert.deepEqual(selectedConfirm?.scenarios, [
    'should create',
    'should not show user access block',
    'should show user access block'
  ]);
  assert.deepEqual(selectedConfirm?.caseMappings.map(item => [item.sourceScenario, item.status, item.coreIds]), [
    ['should create', 'mapped', [
      'SelectedCaseConfirmComponent stops listening to shared state when destroyed',
      'CommonLib current-template parity renders the selected-case confirmation table with its hidden accessible caption'
    ]],
    ['should not show user access block', 'mapped', [
      'list forwards selection and confirmation displays pending changes only',
      'case sharing rendered components renders confirmation rows for pending shares and removals and hides the block without changes'
    ]],
    ['should show user access block', 'mapped', [
      'list forwards selection and confirmation displays pending changes only',
      'case sharing rendered components renders confirmation rows for pending shares and removals and hides the block without changes'
    ]]
  ]);

  const addressGroup = ledger.groups.find(item => item.id === 'common-address-browser-journeys');
  const addressSource = addressGroup?.legacy.find(item => item.path === 'e2e/src/address.spec.ts');
  const firstResult = 'address lookup uses the external endpoint and writes the selected public model';
  assert.deepEqual(addressSource?.caseMappings.map(item => [item.sourceLine, item.status, item.coreIds[0]]), [
    [5, 'mapped', 'blank postcode shows an error without issuing a lookup'],
    [19, 'mapped', firstResult],
    [32, 'mapped', firstResult],
    [46, 'mapped', 'an empty lookup is not selectable and emits no address selection'],
    [56, 'mapped', 'address lookup presents the empty state after an unsuccessful request'],
    [71, 'mapped', 'manual international entry updates the form and switches country and postcode fields']
  ]);
  assert.deepEqual(addressSource.scenarios, addressSource.caseMappings.map(item => item.sourceScenario));
  assert.equal(addressSource.sourceSpecSha256, expected.get('e2e/src/address.spec.ts')[0]);
  assert.deepEqual(addressSource.caseInventory, { active: 6, skipped: 0 });
  assert.deepEqual(
    new Set(addressGroup.core.map(item => item.id.title)),
    new Set(addressSource.caseMappings.flatMap(item => item.coreIds))
  );
  assert.ok(addressGroup.core.every(({ lane, id }) => lane === 'browser' && inventory.browser.required.some(item =>
    item.projectName === id.projectName && item.title === id.title && item.file === 'tests/browser/address/address.spec.mjs')));
  assert.equal(addressGroup.disposition, 'redesign');
  assert.equal(addressGroup.owner.acceptance, 'pending');
  assert.equal(addressGroup.consumerAcceptance, 'pending');
});

test('CommonLib 503 address source maps the service failure and rendered retry alert', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'common-address-postcode-503-transport');
  const source = group?.legacy.find(item => item.path === 'e2e/src/remaining-coverage.spec.ts');
  const browserId = 'CaseField address lookup routes a postcode 503 through the Core service and renders the no-address option with a null model';
  assert.equal(source?.sourceSpecSha256, 'd8783209afd705f9aecfc17c001564ccd953a5569c5fbba94da2754a3b736369');
  assert.deepEqual(source?.caseMappings.map(item => [item.sourceScenario, item.sourceLine, item.status]), [
    ['address service exposes a controlled 5xx failure', 36, 'mapped']
  ]);
  assert.deepEqual(source?.caseMappings[0]?.coreIds, [
    'CommonLib AddressService postcode transport preserves the 503 response for a postcode lookup caller',
    browserId
  ]);
  assert.match(source?.caseMappings[0]?.note ?? '', /503 response.*retry alert.*no-address option.*null model/i);
  assert.ok(group?.core.some(item => item.lane === 'editorUnit'
    && item.id === 'CommonLib AddressService postcode transport preserves the 503 response for a postcode lookup caller'));
  assert.ok(group?.core.some(item => item.lane === 'browser' && item.id.title === browserId
    && item.id.file === 'tests/browser/reference-writers/reference-writers.spec.mjs'));
  assert.ok(inventory.browser.required.some(item => item.title === browserId
    && item.file === 'tests/browser/reference-writers/reference-writers.spec.mjs'));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('CommonLib SafeHtml source cases map directly to the Core public directive', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const sourcePath = 'projects/exui-common-lib/src/lib/directives/safe-html/safe-html.directive.spec.ts';
  const sourceHash = 'cba5ca04ca82efb6eb817f877e42707991b3d0ff017cb3f6bec7931901f59ef7';
  const group = ledger.groups.find(item => item.id === 'common-safe-html-directive-parity');
  const source = group?.legacy[0];
  const expected = [
    ['should render allowed html', 'CommonLib SafeHtmlDirective public parity renders the pinned CommonLib allowed privacy link'],
    ['should remove unsafe html', 'CommonLib SafeHtmlDirective public parity removes unsafe HTML while keeping safe sibling text and attributes']
  ];
  assert.equal(source?.path, sourcePath);
  assert.equal(source?.runner, 'Pinned CommonLib Jasmine source at 6451c0abbc0bfc692dc95cd07c1e4b95877c3033');
  assert.equal(source?.sourceSpecSha256, sourceHash);
  assert.deepEqual(source?.caseInventory, { active: 2, skipped: 0 });
  assert.deepEqual(source?.caseMappings.map(item => [item.sourceScenario, item.coreIds[0], item.status]),
    expected.map(([scenario, id]) => [scenario, id, 'mapped']));
  assert.deepEqual(group?.core.map(item => [item.lane, item.id]), expected.map(([, id]) => ['editorUnit', id]));
  assert.deepEqual(group?.entryPoints, ['@hmcts/rpx-xui-core-lib/ui/safe-html']);
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
  assert.ok(group?.gaps.some(gap => /Server-rendered behavior/i.test(gap)));
  const feature = mapping.features.find(item => item.feature === 'CommonLib SafeHtml public API');
  assert.deepEqual(feature?.contracts.editorUnit.slice(0, 2), expected.map(([, id]) => id));
});

test('CommonLib SearchLocation maps the booking source branches without claiming consumer acceptance', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const sourcePath = 'projects/exui-common-lib/src/lib/components/search-location/search-location.component.spec.ts';
  const sourceHash = 'b82bb9ddb0c75037de1dcedc1d254fc57a137c75c4472fdbaed0503c94727f39';
  const group = ledger.groups.find(item => item.id === 'common-search-location-scenario-parity');
  const source = group?.legacy.find(item => item.path === sourcePath);
  const sourceFile = ledger.sources.common.testFiles.find(item => item.path === sourcePath);
  const booking = source?.caseMappings.find(item => item.sourceLine === 466 && item.occurrence === 2);
  const keyCode = source?.caseMappings.find(item => item.sourceScenario === 'should use keyCode when the keyboard event has no key');
  const keyCodeTitle = 'SearchLocation filters legacy keyCode input and allows modern extended keys only after opt-in';
  const noCheck = 'lookup uses configured arguments and excludes previously selected locations';
  const fallback = 'reset and booking session inputs retain source behavior';
  const baseUnit = 'BOOKINGS_AND_BASE forwards the stored IA and CIVIL locations to the lookup';
  const browserTitle = 'keyboard search presents and selects a location';
  const baseBookingTitle = 'Gallery booking-and-base search sends stored base locations instead of bookable locations';

  assert.deepEqual([source?.sourceSpecSha256, source?.caseInventory], [sourceHash, { active: 22, skipped: 0 }]);
  assert.deepEqual([sourceFile?.sourceSpecSha256, sourceFile?.caseInventory, sourceFile?.disposition],
    [sourceHash, { active: 22, skipped: 0 }, 'mapped']);
  assert.equal(source.caseMappings.length, 22);
  assert.equal(source.caseMappings.filter(item => item.status === 'mapped').length, 21);
  assert.equal(source.caseMappings.filter(item => item.status === 'split-evidence').length, 1);
  assert.equal(source.caseMappings.filter(item => item.status === 'partial').length, 0);
  assert.equal(booking?.sourceScenario, 'should call get locations with the correct parameters');
  assert.equal(booking.status, 'split-evidence');
  assert.deepEqual(booking.coreIds, [noCheck, baseUnit, baseBookingTitle, fallback, browserTitle]);
  const bookingCrosswalk = group.sourceCaseCrosswalk.filter(item => item.sourceSpec === sourcePath
    && item.sourceScenario === 'should call get locations with the correct parameters'
    && item.sourceLine === 466 && item.occurrence === 2);
  assert.deepEqual(new Set(bookingCrosswalk.map(item => item.coreId)),
    new Set([noCheck, baseUnit, baseBookingTitle, fallback, browserTitle]));
  assert.ok(bookingCrosswalk.every(item => item.status === 'mapped'));
  const sourceCrosswalk = group.sourceCaseCrosswalk.filter(item => item.sourceSpec === sourcePath);
  assert.ok(sourceCrosswalk.every(item => item.status === 'mapped'));
  assert.deepEqual([keyCode?.status, keyCode?.coreIds], ['mapped', [keyCodeTitle]]);
  assert.match(keyCode?.note, /defaults to the pinned SearchLocation keydown allowlist/);
  assert.ok(!group.gaps.some(gap => /source scenarios remain partial|Core intentionally accepts digits/.test(gap)));
  assert.ok(group.gaps.some(gap => /allowExtendedInput.*default behavior matches/i.test(gap)));
  assert.ok(group.core.some(item => item.lane === 'unit' && item.id === keyCodeTitle)
    && inventory.unit.required.includes(keyCodeTitle));
  for (const title of [noCheck, fallback, baseUnit]) {
    assert.ok(group.core.some(item => item.lane === 'unit' && item.id === title)
      && inventory.unit.required.includes(title));
  }
  for (const title of [browserTitle, baseBookingTitle]) {
    assert.ok(group.core.some(item => item.lane === 'browser' && item.id.title === title)
      && inventory.browser.required.some(item => item.projectName === 'chromium' && item.title === title
        && item.file === 'tests/browser/search-location/search-location.spec.mjs'));
  }
  assert.equal(group.consumerAcceptance, 'pending');
});

test('source inventories record the latest fetched masters without overwriting their behavioral baseline pins', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const expected = {
    common: ['6451c0abbc0bfc692dc95cd07c1e4b95877c3033', 124, 'ee8aee229f254a318fc78a8b35fb314973689a088f839917c02036c6faa3b2d7'],
    toolkit: ['befe384f55ac08123c3f81fe30cbdabc784fe0f0', 368, 'a2a15076a99d43dae02c4fa7d1cb3288a77280e9569288b9207fb2daf61c4c8f'],
    translation: ['759c6264a9f39229ae442a2d6f45f21d3f69f6d7', 11, '03c7e3b6736e5015b626c0c2c163667736a9f14fa20d28d7de5af419ac47d6ac'],
    node: ['15e12928c0c838aa4d830427bdca53e918725e65', 17, 'e4c0b6f34ef4063e40fc734fe7510d6afb030098c2b0e5e99314dfe2f84e7c48']
  };

  for (const [family, [head, count, manifestHash]] of Object.entries(expected)) {
    const source = ledger.sources[family];
    const current = source.upstreamSnapshot;
    const paths = new Set(source.testFiles.map(record => record.path));
    for (const overlay of source.sourceOverlays ?? []) {
      for (const record of overlay.testFiles) paths.add(record.path);
    }
    const orderedPaths = [...paths].sort();
    assert.equal(current.currentMaster, head, `${family} current origin/master`);
    assert.equal(source.revision, current.comparedWithRevision, `${family} baseline remains explicit`);
    assert.equal(orderedPaths.length, count, `${family} current tracked test-path inventory`);
    assert.equal(createHash('sha256').update(`${orderedPaths.join('\n')}\n`).digest('hex'), manifestHash,
      `${family} current tracked test-path manifest`);
    assert.match(current.reviewStatus, /in progress|incomplete|matches the existing source inventory pin/i,
      `${family} current parity status remains explicit`);
  }

  const toolkit = ledger.sources.toolkit;
  const toolkitCurrent = toolkit.upstreamSnapshot;
  const historicalToolkitOverlay = toolkit.sourceOverlays.find(item => item.revision === 'aa05ad3776c691e94d4665b425302c17fb9fb160');
  assert.deepEqual([
    toolkitCurrent.addedTestPaths,
    toolkitCurrent.removedTestPaths,
    toolkitCurrent.modifiedTestPaths,
    toolkitCurrent.changedOrAddedTestPaths,
    toolkitCurrent.activeTestDeclarations,
    toolkitCurrent.skippedTestDeclarations
  ], [3, 0, 41, 44, 3666, 31]);
  /** @type {Array<[string, string, number, string]>} */
  const toolkitOverlayExpectations = [
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/datetime-picker-range/date-picker-range.component.spec.ts', '0402d1306e8eacc85809f990b9138e8eb4e89422388fc782f66bb628af61582a', 12, 'mapped'],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/workbasket-filters/case-state-multi-select/case-state-multi-select.component.spec.ts', 'f2b7da4fecccb0812767bcb66fc2c213f8f2d19d75427c97fd47bca1b19af7b2', 10, 'mapped'],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/services/session/current-user.service.spec.ts', 'b9a9da6f689eb2877675236d29933abc70522659b8cd1e1d60535c7c8fd7461f', 7, 'mapped']
  ];
  for (const [path, hash, active, disposition] of toolkitOverlayExpectations) {
    const record = historicalToolkitOverlay?.testFiles.find(item => item.path === path);
    assert.deepEqual([record?.sourceSpecSha256, record?.caseInventory, record?.disposition],
      [hash, { active, skipped: 0 }, disposition], path);
  }
  const caseState = ledger.groups.find(item => item.id === 'toolkit-case-state-multi-select');
  assert.equal(caseState?.legacy[0]?.caseMappings.length, 10);
  assert.ok(caseState?.legacy[0]?.caseMappings.every(item => item.status === 'mapped'));
  const caseStateCoreIds = [
    'CaseStateMultiSelectComponent shows Any for an empty selection and starts collapsed',
    'CaseStateMultiSelectComponent uses a labelled fieldset for the selection actions',
    'CaseStateMultiSelectComponent keeps the panel open and emits each selected state',
    'CaseStateMultiSelectComponent selects all states and disables Select All',
    'CaseStateMultiSelectComponent unselects all states and returns the trigger to Any',
    'CaseStateMultiSelectComponent selects a state when its label is clicked and keeps the panel open',
    'CaseStateMultiSelectComponent keeps the panel open when a pointer interaction starts on a label',
    'CaseStateMultiSelectComponent closes immediately when focus moves outside the control',
    'CaseStateMultiSelectComponent closes on Escape and returns focus to the trigger',
    'CaseStateMultiSelectComponent does not open when disabled and disables both selection actions'
  ];
  assert.deepEqual(caseState?.core.map(item => item.id), caseStateCoreIds);
  const caseStateFeature = mapping.features.find(item => item.feature === 'Workbasket filters');
  assert.ok(caseStateCoreIds.every(id => inventory.editorUnit.required.includes(id)
    && caseStateFeature?.contracts.editorUnit.includes(id)));
  assert.ok(caseState?.gaps.some(gap => gap.includes('DatePickerRange')));
  const dateRange = ledger.groups.find(item => item.id === 'toolkit-date-picker-range');
  assert.equal(dateRange?.legacy[0]?.caseMappings.length, 12);
  assert.ok(dateRange?.legacy[0]?.caseMappings.every(item => item.status === 'mapped'));
  assert.ok(dateRange?.gaps.some(gap => /configured date-bound enforcement is not claimed/i.test(gap)));
  assert.ok(dateRange?.core.some(item => item.lane === 'editorUnit' &&
    item.id === 'DatePickerRange rendered parity v20 exposes paired DateTime pickers with both field labels'));
  assert.ok(dateRange?.core.some(item => item.lane === 'editorUnit' &&
    item.id === 'DatePickerRange rendered parity v22 exposes paired Core-owned DateTime pickers with both field labels'));
  assert.ok(dateRange?.core.some(item => item.lane === 'editorUnit' &&
    item.id === 'DatePickerRange rendered parity v22 forwards a child parse error and exposes it accessibly without an inverse-range error'));
  assert.ok(dateRange?.gaps.some(gap => /do not exercise picker selection or render picker-originated min\/max errors/i.test(gap)));
  const currentTemplates = ledger.groups.find(item => item.id === 'common-current-template-deltas');
  assert.equal(currentTemplates?.core.filter(item => item.lane === 'editorUnit').length, 4);
  assert.ok(currentTemplates?.core.some(item => item.lane === 'browser' &&
    item.id.title === 'selected case removal can be cancelled and reflected in confirmation' &&
    item.id.file === 'tests/browser/selected-cases/selected-cases.spec.mjs'));
  assert.ok(currentTemplates?.gaps.some(gap => /source specs listed here do not directly assert/i.test(gap)));
});

test('Toolkit CurrentUserService maps its seven source cases and keeps storage hardening supplemental', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'toolkit-current-user-session-parity');
  const source = group?.legacy[0];
  assert.equal(source?.sourceSpecSha256, 'b9a9da6f689eb2877675236d29933abc70522659b8cd1e1d60535c7c8fd7461f');
  assert.deepEqual(source?.caseInventory, { active: 7, skipped: 0 });
  assert.equal(source?.scenarios.length, 7);
  assert.equal(source?.caseMappings.length, 7);
  assert.ok(source?.caseMappings.every(item => item.status === 'mapped'));
  assert.equal(group?.core.length, 15);
  assert.ok(group?.core.some(item => item.id === 'CurrentUserService Toolkit session contract preserves a consumer-owned details shape with a nullable field'));
  const inventory = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const required = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const featureMap = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  const feature = featureMap.features.find(item => item.feature === 'Current user session');
  for (const contract of group.core) {
    assert.equal(contract.lane, 'editorUnit');
    assert.ok(inventory.editorUnit.required.includes(contract.id));
    assert.ok(required.includes(contract.id));
    assert.ok(feature?.contracts.editorUnit.includes(contract.id));
  }
  assert.ok(group?.gaps.some(gap => /scopes these to each Storage object.*needs owner review/i.test(gap)));
  assert.ok(group?.gaps.some(gap => /selectUserDetails.*actual consumer and application wiring remains unverified/i.test(gap)));
});

test('Toolkit current Case List and flag table keep accessibility limits and external disclosure explicit', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const { toolkit } = ledger.sources;
  const revision = 'b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc';
  const overlay = toolkit.sourceOverlays.find(item => item.revision === revision);
  const root = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/';
  const listPath = root + 'case-list/case-list.component.spec.ts';
  const flagPath = root + 'palette/case-flag/components/case-flag-table/case-flag-table.component.spec.ts';
  const listGroup = ledger.groups.find(item => item.id === 'toolkit-case-list-selection-rendering');
  const flagGroup = ledger.groups.find(item => item.id === 'toolkit-case-flags-read-workflow');
  const listHash = '4c95c3b3372dd9a8f266370464ca5777a6da7dfd2ba929af74a85a97b9a6d4be';
  const flagHash = 'c55664de8ad3060bfebe5715303484ca4888b9ef5baee18833485da3c20b8a50';

  const assertCurrentSpec = (path, hash, active, group) => {
    const records = overlay?.testFiles.filter(item => item.path === path);
    const counts = { active, skipped: 0 };
    assert.deepEqual(records?.map(item => [item.disposition, item.sourceSpecSha256, item.caseInventory]),
      [['partial', hash, counts]]);
    const spec = group.legacy.find(item => item.path === path && item.runner.includes(revision));
    assert.equal(spec?.sourceSpecSha256, hash);
    assert.deepEqual(spec?.caseInventory, counts);
    assert.deepEqual(spec.scenarios, spec.caseMappings.map(item => item.sourceScenario));
    assert.equal(group.owner.acceptance, 'pending');
    assert.equal(group.consumerAcceptance, 'pending');
    return spec.caseMappings;
  };

  const caseList = assertCurrentSpec(listPath, listHash, 25, listGroup);
  assert.deepEqual(caseList.map(item => [item.sourceLine, item.status]), [
    [105, 'mapped'], [112, 'mapped'], [124, 'mapped'], [135, 'mapped'],
    [150, 'mapped'], [164, 'mapped'], [189, 'mapped'], [252, 'mapped']
  ]);
  const labelFixture = 'case list renders the pinned eight-column Toolkit fixture with first-column selection';
  assert.ok(caseList[0].coreIds.includes(labelFixture));
  assert.match(caseList[0].note, /one native associated label with the exact DOM text/);
  assert.deepEqual(caseList[5].coreIds, ['case selection emits the exact row arrays once per change', labelFixture]);
  assert.deepEqual(caseList[6].coreIds, ['select all emits the ordered selected arrays once per toggle', labelFixture]);
  assert.match(caseList[5].note, /actual associated label twice.*emits once per action/);
  assert.match(caseList[6].note, /ordered case references and one emission per toggle/);
  assert.match(caseList[7].note, /exact Select all cases accessible label.*clicking its label leaves it unchecked and emits zero selection events/);
  assert.match(caseList[7].note, /exact Select all cases accessible label.*disabled checkbox/);
  for (const id of new Set(caseList.flatMap(item => item.coreIds))) {
    if (inventory.unit.required.includes(id)) {
      assert.ok(listGroup.core.some(item => item.lane === 'unit' && item.id === id), id);
      continue;
    }
    const isCaseList = item => item.projectName === 'chromium' && item.title === id &&
      item.file === 'tests/browser/case-list/case-list.spec.mjs';
    assert.ok(inventory.browser.required.some(isCaseList), id);
    assert.ok(listGroup.core.some(item => item.lane === 'browser' && isCaseList(item.id)), id);
  }

  const flagTable = assertCurrentSpec(flagPath, flagHash, 12, flagGroup);
  const externalPrivacyId = 'Case flag table rendered contracts shows update reasons to internal users for Inactive and Not approved flags but hides them externally';
  assert.deepEqual(flagTable.map(item => [item.sourceLine, item.status, item.coreIds]), [
    [149, 'owner-gated-divergence', [externalPrivacyId]]
  ]);
  assert.match(flagTable[0].note, /required Core rendered contract asserts the opposite/);
  assert.ok(inventory.editorUnit.required.includes(externalPrivacyId));
  assert.ok(flagGroup.core.some(item => item.lane === 'editorUnit' && item.id === externalPrivacyId));
});

test('Toolkit case viewer access crosswalk pins source inventories and keeps parity gaps explicit', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'toolkit-case-viewer-access-partial');
  /** @type {Array<[string, string, number]>} */
  const expected = [
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/case-viewer/case-challenged-access-request/case-challenged-access-view.component.spec.ts', '762bd65195c3a81ec4434577578dc532b5b42ba11eb30b38fef1c2daa2a8e063', 17],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/case-viewer/case-specific-access-request/case-specific-access-request.component.spec.ts', 'bdd068cb51ef7e815c321e636ebba1ff177fe8902ed8f69d0b4b12a601f2c6ba', 4],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/case-viewer/case-view/case-view.component.spec.ts', '6c1d317195cc858611d72deefc2de7f0f1700141deeb304d9cf683c6281dab71', 4],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/case-viewer/case-viewer.component.spec.ts', '24d00f54f251e3c57fa14b4b3010ade45d9ca5814fcd7ee98c72e7d3dfccb927', 9]
  ];
  const expectedScenarios = [
    [
      'should create component and show the "challenged access" info message banner',
      'should show a validation error if form submitted with no option selected',
      'should restore the document title once the "no selection" validation error is resolved',
      'should clear the "no selection" validation error before form submission when an option is selected',
      'should show a validation error if form submitted with "linked to current case" option selected but no Case Reference',
      'should clear the "Case reference" validation error when another option is selected',
      'should clear the "Case reference" validation error when the associated text field is populated and the form submitted',
      'should clear the "Case reference" value in the model if another option is selected before returning to this one',
      'should show a validation error if form submitted with "Other reason" option selected but no reason',
      'should clear the "Other reason" validation error when another option is selected',
      'should clear the "Other reason" validation error when the associated text field is populated and the form submitted',
      'should clear the "Other reason" value in the model if another option is selected before returning to this one',
      'should go back to the cancel link destination when the Cancel link is clicked',
      'should make a Challenged Access request with correct parameters for the first reason, and navigate to the success page',
      'should make a Challenged Access request with correct parameters for the second reason, and navigate to the success page',
      'should make a Challenged Access request with correct parameters for the third reason, and navigate to the success page',
      'should make a Challenged Access request with correct parameters for the fourth reason, and navigate to the success page'
    ],
    [
      'should create component and show the "specific access" info message banner',
      'should clear the "Specific reason" validation error when the associated text field is populated and the form submitted',
      'should return error when API call fails',
      'should go back to the page before previous one when the "Cancel" link is clicked'
    ],
    [
      'should get case view on loading and announce it',
      'should call alert service and not announce case',
      'should get case view on loading and announce it',
      'should call alert service and not announce case'
    ],
    [
      'should return false if caseDetails is null',
      'should return true if caseDetails is full',
      'should assign caseDetails in activatedRoute',
      'should check caseNotifier if caseDetails is not in activatedRoute',
      'should append _ to duplicate tab',
      'should return true if feature toggling is false',
      'should return true if feature toggling is true and user has access other than CHALLENGED or SPECIFIC',
      'should return false if feature toggling is true and user has BASIC access granted',
      'should return true if feature toggling is true and user has any other access granted'
    ]
  ];

  assert.equal(group?.disposition, 'redesign');
  for (const [index, [path, hash, active]] of expected.entries()) {
    const inventoryRecord = ledger.sources.toolkit.testFiles.find(item => item.path === path);
    const sourceRecord = group?.legacy.find(item => item.path === path);
    assert.equal(inventoryRecord?.sourceSpecSha256, hash, path);
    assert.deepEqual(inventoryRecord?.caseInventory, { active, skipped: 0 }, path);
    assert.equal(sourceRecord?.sourceSpecSha256, hash, path);
    assert.deepEqual(sourceRecord?.caseInventory, { active, skipped: 0 }, path);
    assert.equal(sourceRecord?.caseMappings.length, active, path);
    assert.deepEqual(sourceRecord?.scenarios, expectedScenarios[index], `${path}: pinned scenario titles`);
    assert.deepEqual(sourceRecord?.caseMappings.map(item => item.sourceScenario), expectedScenarios[index], `${path}: every source scenario maps exactly once`);
    for (const mapping of sourceRecord.caseMappings) {
      assert.ok(['mapped', 'partial'].includes(mapping.status), `${path}: ${mapping.sourceScenario}`);
      for (const id of mapping.coreIds) {
        assert.ok(group.core.some(contract => contract.id === id), `${path}: missing group contract ${id}`);
        assert.ok(inventory.editorUnit.required.includes(id), `${path}: unregistered Core contract ${id}`);
      }
    }
  }
  const specificAccessFailure = group?.legacy.find(item => item.path === expected[1][0])
    ?.caseMappings.find(item => item.sourceScenario === 'should return error when API call fails');
  const specificAccessCrosswalk = group?.sourceCaseCrosswalk.find(item =>
    item.sourceSpec === expected[1][0] && item.sourceScenario === 'should return error when API call fails');
  assert.equal(specificAccessFailure?.status, 'partial');
  assert.match(specificAccessFailure?.note ?? '', /500-shaped value through of/);
  assert.equal(specificAccessCrosswalk?.status, 'partial');
  assert.match(specificAccessCrosswalk?.note ?? '', /not an exact response-body mapping/);
  assert.ok(group?.gaps.some(gap => /500-shaped value through of/.test(gap)));
  assert.ok(group.gaps.some(gap => /generic safe alert phrase/.test(gap)));
  assert.ok(group.gaps.some(gap => /active flag stays false/.test(gap)));
  assert.ok(group.gaps.some(gap => /Consumer integration, package adoption, release approval and human acceptance remain open/.test(gap)));
  assert.equal(group.owner.acceptance, 'pending');
  assert.equal(group.consumerAcceptance, 'pending');
});

test('rendered filter rows show verified counts and the consumer adoption gate', () => {
  const html = parse(renderMatrix('verified', mapping, {}, inventory));
  const lanes = html.querySelectorAll('thead th').slice(1).map(cell => cell.text);
  const expected = {
    'Filter state': { unit: 16, package: 2 },
    'Filter renderers': { unit: 12, browser: 21, package: 3 },
    'Capitalize pipe': { unit: 1, package: 1 },
    'Generic Filter': { unit: 20, browser: 10, package: 3 },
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

test('CommonLib FindPerson source inventory distinguishes split coverage from remaining gaps', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const path = 'e2e/src/search.spec.ts';
  const sourceHash = '13dcedf8228fdd8fc2c29845c9fde509d55f9dade3be731df13aaca893d39d62';
  const scenarios = [
    'person — Judicial maps the exact request, excludes selected and assigned people, and emits one keyboard selection',
    'person — All maps both exact requests and combines the consumer domains',
    'person — Legal Ops maps the exact caseworker request and role-filtered result',
    'person — Admin maps the exact caseworker request and role-filtered result',
    'person — CTSC maps the exact caseworker request and role-filtered result',
    'judicials — maps the exact request, excludes selected idamId, and emits one keyboard-selected control record',
    'person — resumed typing clears the current selection without erasing selection history',
    'judicials — keyboard clearing resets the current control without erasing selection history'
  ];
  const record = ledger.sources.common.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'common-find-person-all-domain-search');
  const source = group?.legacy[0];
  const mappings = source?.caseMappings ?? [];
  assert.equal(record?.disposition, 'mapped');
  assert.equal(record?.sourceSpecSha256, sourceHash);
  assert.deepEqual(record?.caseInventory, { active: 8, skipped: 0 });
  assert.equal(source?.sourceSpecSha256, sourceHash);
  assert.deepEqual(source?.caseInventory, { active: 8, skipped: 0 });
  assert.deepEqual(record?.scenarios, scenarios);
  assert.deepEqual(source?.scenarios, scenarios);
  assert.deepEqual(mappings.map(item => item.sourceScenario), scenarios);
  assert.equal(mappings.filter(item => item.status === 'unmapped').length, 0);
  const combinedBrowser = {
    projectName: 'chromium',
    title: 'FindPerson waits for both all-role lookups before showing judicial-first results',
    feature: 'find-person',
    file: 'tests/browser/find-person/person.spec.mjs',
  };
  const allDomain = mappings.find(item => item.sourceScenario === scenarios[1]);
  assert.equal(allDomain?.status, 'split-evidence');
  assert.ok(allDomain?.coreIds.some(id => JSON.stringify(id) === JSON.stringify(combinedBrowser)));
  const directAll = 'find-person role lookup forwards options to both All branches and preserves result order and duplicates';
  const directComponent = 'FindPerson current CommonLib delegation combines judicial and caseworker matches without an assigned user and returns no options for an empty term';
  const directSingle = 'find-person role lookup sends only the selected branch and empty fallback requests nothing';
  const directFailure = 'find-person All role lookup propagates the original branch error without emitting results';
  const currentOverlay = ledger.sources.common.sourceOverlays.find(
    overlay => overlay.revision === '1594ec65f6262368fb7e013c773961dd59aecf81'
  );
  const latestCurrentOverlay = ledger.sources.common.sourceOverlays.find(
    overlay => overlay.revision === '6451c0abbc0bfc692dc95cd07c1e4b95877c3033'
  );
  for (const [sourcePath, scenario] of [
    ['projects/exui-common-lib/src/lib/components/find-person/find-person.component.spec.ts', 'can filter through both judicial and caseworkers'],
    ['projects/exui-common-lib/src/lib/services/find-person/find-person.service.spec.ts', 'should return judicial and caseworker people for all person roles'],
  ]) {
    const directService = sourcePath.endsWith('/services/find-person/find-person.service.spec.ts');
    const exactSource = group?.legacy.find(item => item.path === sourcePath);
    const currentInventory = (directService ? latestCurrentOverlay : currentOverlay)?.testFiles.find(item => item.path === sourcePath);
    assert.ok(exactSource && currentInventory, sourcePath);
    assert.equal(exactSource.sourceSpecSha256, currentInventory.sourceSpecSha256);
    assert.deepEqual(exactSource.caseInventory, currentInventory.caseInventory);
    const sourceCase = exactSource.caseMappings.find(item => item.sourceScenario === scenario);
    assert.equal(sourceCase?.status, 'mapped');
    assert.deepEqual(sourceCase?.coreIds, directService ? [directAll, combinedBrowser] : [combinedBrowser, directComponent]);
    if (directService) assert.equal(sourceCase?.sourceLine, 294);
  }
  const repeatSelection = {
    projectName: 'chromium',
    title: 'resumed typing clears the selected person while retaining selection history',
    feature: 'find-person',
    file: 'tests/browser/find-person/person.spec.mjs'
  };
  const judicialUnit = 'judicial search excludes already selected people and forwards search options';
  const servicePath = 'projects/exui-common-lib/src/lib/services/find-person/find-person.service.spec.ts';
  const judicialCase = 'should return judicial or CTSC people for judicial person roles';
  const service = group?.legacy.find(item => item.path === servicePath);
  const serviceInventory = latestCurrentOverlay?.testFiles.find(item => item.path === servicePath);
  assert.equal(serviceInventory?.disposition, 'mapped');
  assert.deepEqual([serviceInventory?.sourceSpecSha256, serviceInventory?.caseInventory], [
    '2890e660fd99d50d16191afb2f705f0db54a6a1b42c6762754dac3f28f23ddb1', { active: 16, skipped: 0 }
  ]);
  const repeatCase = service?.caseMappings.find(item => item.sourceScenario === judicialCase);
  assert.deepEqual([repeatCase?.sourceLine, repeatCase?.status, repeatCase?.coreIds], [324, 'mapped', [directSingle, judicialUnit, repeatSelection]]);
  assert.equal(ledger.groups.flatMap(item => item.legacy.filter(record => record.path === servicePath))
    .filter(record => record.scenarios?.includes(judicialCase)).length, 1);
  assert.ok(inventory.unit.required.includes(judicialUnit));
  assert.ok(group.core.some(item => item.lane === 'unit' && item.id === judicialUnit));
  assert.ok(group.core.some(item => item.lane === 'browser' && JSON.stringify(item.id) === JSON.stringify(repeatSelection)));
  assert.deepEqual(inventory.browser.required.filter(item => item.title === repeatSelection.title), [repeatSelection]);
  const personFeature = mapping.features.find(item => item.feature === 'Find person');
  for (const id of [directAll, directSingle, directFailure]) {
    assert.ok(inventory.unit.required.includes(id));
    assert.ok(personFeature?.contracts.unit.includes(id));
    assert.ok(group.core.some(contract => contract.lane === 'unit' && contract.id === id));
  }
  const enforcement = ledger.groups.find(item => item.id === 'common-find-person-enforcement-role');
  const workerCase = enforcement?.legacy.find(item => item.path === servicePath)?.caseMappings[0];
  assert.deepEqual([workerCase?.sourceLine, workerCase?.status, workerCase?.coreIds[0]], [346, 'mapped', directSingle]);
  assert.ok(enforcement?.core.some(contract => contract.lane === 'unit' && contract.id === directSingle));
  assert.deepEqual(personFeature?.contracts.browser.filter(item => item.title === repeatSelection.title), [{
    projectName: repeatSelection.projectName,
    title: repeatSelection.title,
    feature: repeatSelection.feature
  }]);
  assert.ok(group?.core.some(item => item.lane === 'browser' && JSON.stringify(item.id) === JSON.stringify(combinedBrowser)));
  assert.ok(inventory.browser.required.some(item => JSON.stringify(item) === JSON.stringify(combinedBrowser)));
  assert.ok(mapping.features.find(item => item.feature === 'Find person')?.contracts.browser.some(
    id => JSON.stringify(id) === JSON.stringify(combinedBrowser)
  ));
  assert.equal(mappings.find(item => item.sourceScenario === scenarios[6])?.status, 'mapped');
  assert.equal(mappings.find(item => item.sourceScenario === scenarios[7])?.status, 'mapped');
  assert.ok(group?.core.some(item => item.lane === 'browser' && item.id?.title === 'resumed typing clears the selected person while retaining selection history'));
  assert.ok(group?.core.some(item => item.lane === 'browser' && item.id?.title === 'judicial lookup clears the selected control with the keyboard and retains selection history'));
  assert.ok(group?.gaps.every(gap => !/resumed-typing case remains partial/i.test(gap)));
  assert.ok(group?.gaps.some(gap => /Consumer integration and human acceptance/.test(gap)));
  assert.ok(inventory.browser.required.some(item => item.title === 'resumed typing clears the selected person while retaining selection history'));
  assert.ok(inventory.browser.required.some(item => item.title === 'judicial lookup clears the selected control with the keyboard and retains selection history'));
});

test('CommonLib FindPerson component cases map to registered Core public contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const path = 'projects/exui-common-lib/src/lib/components/find-person/find-person.component.spec.ts';
  const hash = '6af8b181e5f1d52bd55464ca1b710f9f0445ec0be2151adeb4817d7478a699d2';
  const overlay = ledger.sources.common.sourceOverlays.find(item => item.revision === '1594ec65f6262368fb7e013c773961dd59aecf81');
  const source = overlay?.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'common-find-person-component-public-contract');
  const record = group?.legacy.find(item => item.path === path);
  const expected = ['is Truthy', 'input element changes triggers search', 'selection change emits change with person',
    'getDisplayName Non Judicial with email', 'getDisplayName Non Judicial with no email', 'getDisplayName Judicial',
    'should emit an event when search person emits an event to the component'];
  assert.deepEqual([source?.sourceSpecSha256, source?.caseInventory, source?.disposition], [hash, { active: 10, skipped: 0 }, 'mapped']);
  assert.deepEqual([record?.sourceSpecSha256, record?.caseInventory], [hash, { active: 10, skipped: 0 }]);
  assert.deepEqual(record?.scenarios, expected);
  assert.deepEqual(record?.caseMappings.map(item => item.sourceScenario), expected);
  assert.equal(record?.caseMappings.find(item => item.sourceScenario === expected[1])?.status, 'split-evidence');
  assert.equal(record?.caseMappings.filter(item => item.status === 'unmapped').length, 0);
  const allDomain = ledger.groups.find(item => item.id === 'common-find-person-all-domain-search')?.legacy.find(item => item.path === path);
  const fallback = ledger.groups.find(item => item.id === 'common-find-person-display-name-fallback')?.legacy.find(item => item.path === path);
  const allCases = [...record.scenarios, ...allDomain.scenarios, ...fallback.scenarios];
  assert.equal(allCases.length, 10);
  assert.equal(new Set(allCases).size, 10);
});

test('CommonLib ShareCase source inventory maps exact behavior contracts and retains adoption gaps', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const path = 'projects/exui-common-lib/src/lib/components/share-case/share-case.component.spec.ts';
  const sourceHash = 'dc3a7181baf59d7de5c6d802621d19d5ea562170db8051dd0511af1db2569293';
  const record = ledger.sources.common.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'common-share-case-continuation-scenario-parity');
  assert.equal(record?.sourceSpecSha256, sourceHash);
  assert.deepEqual(record?.caseInventory, { active: 24, skipped: 0 });
  assert.equal(group?.legacy[0]?.sourceSpecSha256, sourceHash);
  assert.deepEqual(group?.legacy[0]?.caseInventory, { active: 24, skipped: 0 });
  const source = group?.legacy[0];
  const mappings = group?.caseMappings ?? [];
  assert.equal(mappings.length, 24);
  assert.deepEqual(mappings.map(item => item.sourceScenario).sort(), source?.scenarios.slice().sort());
  assert.equal(mappings.filter(item => item.status === 'mapped').length, 24);
  assert.deepEqual(mappings.filter(item => item.status === 'unmapped').map(item => item.sourceScenario), []);
  for (const mappingCase of mappings) {
    assert.ok(['mapped', 'unmapped'].includes(mappingCase.status), mappingCase.sourceScenario);
    if (mappingCase.status === 'unmapped') assert.deepEqual(mappingCase.coreIds, [], mappingCase.sourceScenario);
    for (const id of mappingCase.coreIds) {
      assert.ok(group.core.some(contract => typeof contract.id === 'string' ? contract.id === id : contract.id.title === id), `${mappingCase.sourceScenario}: unknown Core contract ${JSON.stringify(id)}`);
    }
  }
  assert.ok(group?.core.some(item => item.id === 'continue is blocked when every case has zero remaining assignees'));
  assert.ok(group?.core.some(item => item.id === 'case sharing rendered components renders an empty case list and keeps Add disabled with no cases after user selection'));
  assert.ok(group?.core.some(item => item.id === 'case sharing rendered components shows default help and hides removal controls'));
  assert.ok(group?.core.some(item => item.id === 'case sharing rendered components displays removal controls and guidance when enabled'));
  assert.ok(group?.gaps.some(gap => /real consumer wiring/i.test(gap)));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('Toolkit FlagType crosswalk maps both pinned nested lookup assertions', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const sourcePath = 'projects/ccd-case-ui-toolkit/src/lib/shared/domain/case-flag/flag-type.model.spec.ts';
  const sourceHash = '883027f43165416f043bc730e540d73840c3b8fe087220a863ff14596de38f04';
  const group = ledger.groups.find(item => item.id === 'toolkit-flag-type-model-nested-search');
  const sourceInventory = ledger.sources.toolkit.testFiles.find(item => item.path === sourcePath);
  const source = group?.legacy.find(item => item.path === sourcePath);
  const ids = [
    'FlagType Toolkit source parity returns a matching nested flag and its parent path',
    'FlagType Toolkit source parity returns false and an empty path when the flag cannot be found'
  ];
  const feature = mapping.features.find(item => item.feature === 'Case editor: flags and language');

  assert.equal(ledger.sources.toolkit.revision, '64356ad3baa57f6dbb5b40bd946eda80317e2f8a');
  assert.deepEqual([sourceInventory?.disposition, sourceInventory?.sourceSpecSha256, sourceInventory?.caseInventory],
    ['mapped', sourceHash, { active: 2, skipped: 0 }]);
  assert.deepEqual([source?.sourceSpecSha256, source?.caseInventory, source?.caseMappings.length],
    [sourceHash, { active: 2, skipped: 0 }, 2]);
  assert.deepEqual(source?.caseMappings.map(item => item.coreIds), ids.map(id => [id]));
  assert.ok(source?.caseMappings.every(item => item.status === 'mapped'));
  assert.ok(ids.every(id => inventory.editorUnit.required.includes(id)));
  assert.ok(ids.every(id => feature?.contracts.editorUnit.includes(id)));
  assert.match(source?.caseMappings[1]?.note ?? '', /title says undefined, but its assertion expects false/i);
});

test('CommonLib LetDirective and CapitalizePipe map the combined rendered source scenario', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const sourcePath = 'e2e/src/remaining-coverage.spec.ts';
  const sourceHash = 'd8783209afd705f9aecfc17c001564ccd953a5569c5fbba94da2754a3b736369';
  const group = ledger.groups.find(item => item.id === 'common-let-directive-null-restoration');
  const sourceInventory = ledger.sources.common.testFiles.find(item => item.path === sourcePath);
  const source = group?.legacy.find(item => item.path === sourcePath);
  const id = 'let directive retains one context while its value becomes null and is restored';
  const feature = mapping.features.find(item => item.feature === 'Task and work-type lookups');
  const packageManifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

  assert.equal(ledger.sources.common.upstreamSnapshot.currentMaster, '6451c0abbc0bfc692dc95cd07c1e4b95877c3033');
  assert.equal(source?.runner, 'CommonLib Playwright source at current master 6451c0abbc0bfc692dc95cd07c1e4b95877c3033; source spec content matches the earlier pinned overlay');
  assert.deepEqual([sourceInventory?.sourceSpecSha256, sourceInventory?.caseInventory],
    [sourceHash, { active: 11, skipped: 0 }]);
  assert.equal(source?.caseMappings[0]?.status, 'mapped');
  assert.deepEqual(source?.caseMappings[0]?.coreIds, [
    id,
    'let directive updates both template variables without recreating its view',
    'Capitalize lowers the input and capitalizes only the first character',
    'CommonLib LetDirective null-restoration parity keeps the rendered view connected while both aliases transition through null and restore'
  ]);
  assert.ok(inventory.unit.required.includes(id));
  assert.ok(feature?.contracts.unit.includes(id));
  const renderedId = 'CommonLib LetDirective null-restoration parity keeps the rendered view connected while both aliases transition through null and restore';
  assert.ok(inventory.editorUnit.required.includes(renderedId));
  assert.ok(feature?.contracts.editorUnit.includes(renderedId));
  assert.ok(packageManifest.scripts.test.includes('tests/generic-filter/generic-filter.test.mjs'));
  assert.match(source?.caseMappings[0]?.note ?? '', /same view element remains connected/i);
  assert.deepEqual(group?.gaps, []);
});

test('Toolkit FocusService maps both pinned source behaviors to registered Core contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const contracts = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const requiredSpecs = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const featureEvidence = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/services/window/focus.service.spec.ts';
  const hash = '71de219dc49c75a352045c27069ee417a651ec55658d35b5e3a0030e34639d0d';
  const scenarios = ['does nothing when no element found', 'focuses on the found element'];
  const ids = [
    'Toolkit FocusService parity looks up the configured target and does nothing when it is absent',
    'Toolkit FocusService parity looks up the configured target and focuses it when present'
  ];
  const group = ledger.groups.find(item => item.id === 'toolkit-focus-service-parity');
  const inventorySource = ledger.sources.toolkit.testFiles.find(item => item.path === path);
  const source = group?.legacy.find(item => item.path === path);
  const feature = featureEvidence.features.find(item => item.feature === 'Toolkit FocusService behavior parity');

  assert.equal(ledger.sources.toolkit.revision, '64356ad3baa57f6dbb5b40bd946eda80317e2f8a');
  assert.deepEqual([inventorySource?.disposition, inventorySource?.sourceSpecSha256, inventorySource?.caseInventory],
    ['mapped', hash, { active: 2, skipped: 0 }]);
  assert.deepEqual([source?.sourceSpecSha256, source?.caseInventory, source?.scenarios, source?.caseMappings.length],
    [hash, { active: 2, skipped: 0 }, scenarios, 2]);
  assert.deepEqual(source?.caseMappings.map(item => item.sourceScenario), scenarios);
  assert.deepEqual(source?.caseMappings.map(item => item.coreIds[0]), ids);
  assert.ok(source?.caseMappings.every(item => item.status === 'mapped' && item.coreIds.length === 1));
  assert.deepEqual(group?.core.map(item => item.id), ids);
  assert.deepEqual(feature?.contracts.editorUnit, ids);
  for (const id of ids) {
    assert.ok(contracts.editorUnit.required.includes(id), `missing contract: ${id}`);
    assert.ok(requiredSpecs.includes(id), `missing required spec: ${id}`);
  }
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('Toolkit AuthService maps only the pinned sign-in redirect construction case', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const contracts = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const requiredSpecs = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const featureEvidence = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/services/auth/auth.service.spec.ts';
  const hash = 'a94e62804fc259f71a6f7dec6e7b91ec3849e4d0e99f1e9e5ce3c3482f8195c3';
  const scenario = 'should redirect IDAM login page';
  const id = 'AuthService login redirect migration contract builds the IDAM login URL with an encoded redirect URI from the current origin';
  const group = ledger.groups.find(item => item.id === 'toolkit-auth-service-redirect');
  const sourceInventory = ledger.sources.toolkit.testFiles.find(item => item.path === path);
  const source = group?.legacy.find(item => item.path === path);
  const feature = featureEvidence.features.find(item => item.feature === 'Toolkit AuthService sign-in redirect construction');

  assert.ok(source?.runner.endsWith('aa05ad3776c691e94d4665b425302c17fb9fb160'));
  assert.deepEqual([sourceInventory?.disposition, sourceInventory?.sourceSpecSha256, sourceInventory?.caseInventory],
    ['mapped', hash, { active: 1, skipped: 0 }]);
  assert.deepEqual([source?.sourceSpecSha256, source?.caseInventory, source?.scenarios],
    [hash, { active: 1, skipped: 0 }, [scenario]]);
  assert.deepEqual(source?.caseMappings.map(item => [item.sourceScenario, item.status, item.coreIds]),
    [[scenario, 'mapped', [id]]]);
  assert.deepEqual(group?.core, [{ lane: 'editorUnit', id }]);
  assert.deepEqual(feature?.contracts.editorUnit, [id]);
  assert.ok(contracts.editorUnit.required.includes(id));
  assert.ok(requiredSpecs.includes(id));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
  assert.match(group?.gaps[0] ?? '', /No OAuth exchange.*callback\/state validation/i);
});

test('Toolkit ReadCookieService and GreyBarService map only their pinned behavior cases', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const contracts = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const requiredSpecs = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const cases = [
    {
      groupId: 'toolkit-read-cookie-service',
      path: 'projects/ccd-case-ui-toolkit/src/lib/shared/services/cookie/read-cookie-service.spec.ts',
      hash: '54c16ef36f82dd3d787f358e76b3531c88e5659741afb0dac5bdbb51e6a3b51e',
      scenarios: ['should get a cookie'],
      ids: ['Event language cookie and task context keeps the raw value after the first equals sign and matches the exact cookie name']
    },
    {
      groupId: 'toolkit-grey-bar-service-toggle-state',
      path: 'projects/ccd-case-ui-toolkit/src/lib/shared/directives/conditional-show/services/grey-bar.service.spec.ts',
      hash: 'c38ce9a0c1fdb6a15a476e2a681453df6a617b9c0e528336701f7079149b11ad',
      scenarios: ['test add toggled to show', 'test remove toggled to show'],
      ids: ['GreyBarService migration contract tracks fields toggled to show and clears them when reset']
    }
  ];

  for (const item of cases) {
    const group = ledger.groups.find(candidate => candidate.id === item.groupId);
    const inventory = ledger.sources.toolkit.testFiles.find(candidate => candidate.path === item.path);
    const source = group?.legacy.find(candidate => candidate.path === item.path);
    assert.deepEqual([inventory?.disposition, inventory?.sourceSpecSha256, inventory?.caseInventory],
      ['mapped', item.hash, { active: item.scenarios.length, skipped: 0 }]);
    assert.deepEqual([source?.sourceSpecSha256, source?.caseInventory, source?.scenarios],
      [item.hash, { active: item.scenarios.length, skipped: 0 }, item.scenarios]);
    assert.deepEqual(source?.caseMappings.map(mapping => [mapping.sourceScenario, mapping.status, mapping.coreIds]),
      item.scenarios.map(scenario => [scenario, 'mapped', item.ids]));
    assert.deepEqual(group?.core.map(contract => contract.id), item.ids);
    for (const id of item.ids) {
      assert.ok(contracts.editorUnit.required.includes(id), `missing contract: ${id}`);
      assert.ok(requiredSpecs.includes(id), `missing required spec: ${id}`);
    }
    assert.equal(group?.owner.acceptance, 'pending');
    assert.equal(group?.consumerAcceptance, 'pending');
  }
});

test('Toolkit OrganisationService self-spy smoke case stays unmapped consistently in both ledger views', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/services/organisation/organisation.service.spec.ts';
  const scenario = 'should call getActiveOrganisations() ';
  const inventory = ledger.sources.toolkit.testFiles.find(item => item.path === path);
  const groupSource = ledger.groups.find(item => item.id === 'toolkit-organisation-service-source-projection-parity')
    ?.legacy.find(item => item.path === path);
  const inventoryMapping = inventory?.caseMappings.find(item => item.sourceScenario === scenario);
  const groupMapping = groupSource?.caseMappings.find(item => item.sourceScenario === scenario);

  assert.equal(inventoryMapping?.status, 'unmapped');
  assert.deepEqual(inventoryMapping?.coreIds, []);
  assert.equal(groupMapping?.status, inventoryMapping?.status);
  assert.deepEqual(groupMapping?.coreIds, inventoryMapping?.coreIds);
});

test('CommonLib negative search and selected-case mappings retain exact source inventories and evidence limits', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const expected = [
    {
      path: 'e2e/src/search.negative.spec.ts',
      hash: '21a5089889b4f6d686f78d99d241219599d66ad07abe94be7eab56b5706eecc7',
      count: 5,
      groupId: 'common-find-person-negative-search-recovery',
      mapped: [
        'FindPerson renders parent validation after an empty search without selecting a person',
        'FindPerson empty results recover to a new selection',
        'SearchJudicials selects the visible result with a pointer action and records the exact model',
        'FindPerson HTTP 500 replaces stale results with the empty contract',
        'SearchJudicials does not query or show suggestions below the minimum search length'
      ]
    },
    {
      path: 'e2e/src/selected-case.spec.ts',
      hash: '75064a0066a17ae270d146cb62bf7339a4ec35bbf0834a79828eaea047f80a9a',
      count: 5,
      groupId: 'common-selected-case-e2e-selection-contract',
      mapped: [
        'selected case list exposes no-user state and unselect output',
        'selected case confirmation renders pending access and change link',
        'selected case component emits the direct unselect contract',
        'selected case component emits synchronize output when a user is removed',
        'selected case confirmation component renders its direct pending contract'
      ]
    }
  ];

  for (const source of expected) {
    const record = ledger.sources.common.testFiles.find(item => item.path === source.path);
    const group = ledger.groups.find(item => item.id === source.groupId);
    const legacy = group?.legacy.find(item => item.path === source.path);
    assert.equal(record?.disposition, 'mapped', source.path);
    assert.equal(record?.sourceSpecSha256, source.hash, source.path);
    assert.deepEqual(record?.caseInventory, { active: source.count, skipped: 0 }, source.path);
    assert.equal(legacy?.sourceSpecSha256, source.hash, source.path);
    assert.deepEqual(legacy?.caseInventory, { active: source.count, skipped: 0 }, source.path);
    assert.deepEqual(legacy?.caseMappings.map(item => item.sourceScenario), source.mapped, source.path);
    for (const mappingCase of legacy.caseMappings) {
      for (const id of mappingCase.coreIds) {
      assert.ok(group.core.some(contract => typeof contract.id === 'string' ? contract.id === id : JSON.stringify(contract.id) === JSON.stringify(id)), `${source.path}: unmapped Core ID ${JSON.stringify(id)}`);
      }
    }
    for (const contract of group.core) {
      assert.ok(inventory[contract.lane].required.some(required => JSON.stringify(required) === JSON.stringify(contract.id)), `${source.path}: unknown Core contract ${contract.lane}`);
    }
  }

  const negative = ledger.groups.find(item => item.id === 'common-find-person-negative-search-recovery');
  assert.equal(negative.legacy[0].caseMappings.length, 5);
  assert.ok(negative.legacy[0].caseMappings.every(mapping => mapping.status === 'mapped'));
  assert.ok(negative.core.some(contract => contract.id?.title === 'FindPerson empty results recover to a new selection'));
  assert.ok(negative.core.some(contract => contract.id?.title === 'SearchJudicials selects the visible result with a pointer action and records the exact model'));
  assert.ok(negative.core.some(contract => contract.id?.title === 'FindPerson HTTP 500 replaces stale results with the empty contract'));
  assert.ok(negative.gaps.some(gap => /Real consumer parent-form and endpoint\/interceptor wiring/.test(gap)));
  assert.equal(negative.consumerAcceptance, 'pending');
  const selected = ledger.groups.find(item => item.id === 'common-selected-case-e2e-selection-contract');
  assert.ok(selected.gaps.some(gap => /Real consumer routing/.test(gap)));
  const emptyAccess = selected.legacy[0].caseMappings.find(item => item.sourceScenario === 'selected case list exposes no-user state and unselect output');
  const browserRef = { projectName: 'chromium', title: 'sharing shows an empty access list and emits only the deselected case', feature: 'selected-cases', file: 'tests/browser/selected-cases/share-case.spec.mjs' };
  assert.equal(emptyAccess?.status, 'split-evidence');
  assert.equal(emptyAccess?.sourceLine, 5);
  assert.deepEqual(emptyAccess?.coreIds.at(-1), browserRef);
  const changeLinkId = 'case sharing rendered components navigates from Change selected case to edit pending access without confirming it';
  const selectedFeature = mapping.features.find(item => item.feature === 'Selected case sharing components');
  const requiredEditorSpecs = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  assert.deepEqual(selected.core.filter(item => item.id === changeLinkId), [{ lane: 'editorUnit', id: changeLinkId }]);
  for (const ids of [inventory.editorUnit.required, requiredEditorSpecs, selectedFeature?.contracts.editorUnit]) {
    assert.equal(ids?.filter(item => item === changeLinkId).length, 1);
  }
  assert.ok(selected.legacy[0].caseMappings.every(item => !item.coreIds.includes(changeLinkId)));
  assert.ok(selected.evidence.includes('https://github.com/hmcts/rpx-xui-common-lib/blob/1594ec65f6262368fb7e013c773961dd59aecf81/projects/exui-common-lib/src/lib/components/selected-case-confirm/selected-case-confirm.component.html#L8-L11'));
  assert.ok(selected.evidence.includes('https://github.com/hmcts/rpx-xui-webapp/blob/0f6e6ac11506312eeb3c1a6953fce6c463dd0b25/src/cases/containers/case-share-confirm/case-share-confirm.component.html#L7-L11'));
  assert.match(selected.rationale, /test router reaches its edit destination and pending additions and removals remain unchanged/);
  assert.match(selected.rationale, /pinned source specs do not assert this route transition/);
  assert.ok(selected.gaps.some(gap => /Real consumer routing, API integration, persistence and human acceptance remain unverified/.test(gap)));
  assert.equal(selected.consumerAcceptance, 'pending');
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

test('Toolkit profile and staff-search configuration crosswalk maps the pinned source suites', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'toolkit-profile-and-staff-search-configuration-parity');
  assert.ok(group, 'profile and staff-search source cases need an explicit disposition');
  const expected = [
    { path: 'projects/ccd-case-ui-toolkit/src/lib/shared/domain/profile/profile.model.spec.ts', hash: '8ec07869989e3fbf897300ee1635d4e9a409f78630e6531eb0ad57939aa3eda4', active: 12 },
    { path: 'projects/ccd-case-ui-toolkit/src/lib/shared/domain/work-allocation/staff-user-search-configuration.spec.ts', hash: '72fc9bf045391e164a093f1986ffaa1379b9d6cf8dc1060fc9405256ce247459', active: 26 },
    { path: 'projects/ccd-case-ui-toolkit/src/lib/shared/services/profile/profile.service.spec.ts', hash: 'e99ae0cf61e1b18d5cddba7ba97b9edb548d6cbb371f288e883fef1880764e14', active: 5 },
    { path: 'projects/ccd-case-ui-toolkit/src/lib/shared/services/profile/profile.resolver.spec.ts', hash: '26b2870df7ee271ad0e48860fd7a8d9343198111bdf7cf94a254cbff0d8f7452', active: 1 }
  ];
  for (const { path, hash, active } of expected) {
    const source = ledger.sources.toolkit.testFiles.find(item => item.path === path);
    const legacy = group.legacy.find(item => item.path === path);
    assert.equal(source?.sourceSpecSha256, hash, path);
    assert.deepEqual(source?.caseInventory, { active, skipped: 0 }, path);
    assert.equal(source?.disposition, 'mapped', path);
    assert.equal(legacy?.sourceSpecSha256, hash, path);
    assert.equal(legacy?.caseMappings?.length, active, path);
  }
  const required = new Set(inventory.editorUnit.required);
  for (const mapping of group.legacy.flatMap(source => source.caseMappings)) {
    assert.ok(mapping.coreIds.length > 0, mapping.sourceScenario);
    assert.ok(mapping.coreIds.every(id => required.has(id)), mapping.sourceScenario);
  }
  const configuration = group.legacy.find(source => source.path === expected[1].path);
  assert.equal(configuration.caseMappings.filter(mapping => mapping.status === 'mapped').length, 26);
});

test('all migrated Node server cases have named feature groups', () => {
  assert.equal(inventory.nodeServerUnit.required.length, 257);
  assert.equal(mapping.suiteGroups.filter(group => group.lane === 'nodeServerUnit').length, 10);
  const html = renderMatrix('verified', mapping, {}, inventory);
  for (const feature of ['Node logger namespaces', 'Node HTTP session middleware', 'Node content security policy', 'Node authentication strategy', 'Node login handler failure completion', 'Node OIDC authentication', 'Node token refresh integration',
    'Node OAuth2 authentication', 'Node service authentication', 'Node application middleware', 'Node file sessions', 'Node Redis sessions', 'Node outbound HTTP']) {
    assert.ok(html.includes(feature));
  }
  assert.match(html, /<th scope="col">nodeServerUnit<\/th>/);
  assert.match(html, /62 required cases passed/);
  assert.match(html, /21 required cases passed/);
  const auth = parse(html).querySelectorAll('tbody tr').find(row => row.querySelector('th')?.text === 'Node authentication strategy');
  assert.match(auth.text, /33 required cases passed/);
  const loginFailures = parse(html).querySelectorAll('tbody tr').find(row => row.querySelector('th')?.text === 'Node login handler failure completion');
  assert.match(loginFailures.text, /5 required cases passed/);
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

test('CommonLib GOV.UK shell records pinned source inventories and avoids duplicate banner behavior claims', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const expected = new Map([
    ['commonlib-main-wrapper-shell', ['projects/exui-common-lib/src/lib/gov-ui/components/hmcts-main-wrapper/hmcts-main-wrapper.component.spec.ts', '5c15b3e1c4b5b92c997809be0ed8aee99deb557964da8682a6324334c2d6735d', 4]],
    ['commonlib-primary-navigation-shell', ['projects/exui-common-lib/src/lib/gov-ui/components/hmcts-primary-navigation/hmcts-primary-navigation.component.spec.ts', '941f78ca14b4833efd028187cbfb29fd8c7082d19748e0093e829dd988e0b904', 2]],
    ['commonlib-sub-navigation-shell', ['projects/exui-common-lib/src/lib/gov-ui/components/hmcts-sub-navigation/hmcts-sub-navigation.component.spec.ts', '3a8a8f70157e4a38aa9375f5042ecc94144096005246571e5250df5b8b4c17e2', 3]],
    ['commonlib-banner-shell', ['projects/exui-common-lib/src/lib/gov-ui/components/hmcts-banner/hmcts-banner.component.spec.ts', '62a23439b801a441ebba6c66afc8b8adb8db360f62510a40fb510dbc42139c20', 9]],
    ['commonlib-identity-bar-shell', ['projects/exui-common-lib/src/lib/gov-ui/components/hmcts-identity-bar/hmcts-identity-bar.component.spec.ts', '7b1693008f0fa1b5398c873334ea8538874401af259ba6380a7d9a557701a382', 4]],
  ]);
  const groups = new Map(ledger.groups.map(group => [group.id, group]));
  for (const [id, [path, hash, active]] of expected) {
    const group = groups.get(id);
    assert.ok(group, `Missing mapped source group ${id}`);
    assert.ok(group.legacy.some(source => source.path === path && source.sourceSpecSha256 === hash && source.caseInventory.active === active && source.caseInventory.skipped === 0 && source.scenarios.length === active), id);
    assert.equal(group.owner.acceptance, 'pending', id);
    assert.equal(group.consumerAcceptance, 'pending', id);
    assert.ok(group.core.length, `${id} must reference an existing Core contract`);
  }
  const banner = groups.get('commonlib-banner-shell');
  assert.match(banner.rationale, /count assertion overlaps/i);
  assert.match(banner.rationale, /do not establish two distinct count behaviors/i);
});

test('CommonLib UserList and primary-navigation occurrences use existing required contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const currentPin = '6451c0abbc0bfc692dc95cd07c1e4b95877c3033';
  const overlay = ledger.sources.common.sourceOverlays.find(item => item.revision === '1594ec65f6262368fb7e013c773961dd59aecf81');
  const userKeys = 'users without a route can be selected with the keyboard';
  const userClick = 'user list pages through users and emits the chosen user';
  const userIdentity = 'user list retains the legacy 50-item page and emits the selected user';
  const navigation = 'primary navigation is login-gated, labelled, translated and route-aware';
  const groups = [
    {
      id: 'common-user-list-selection-parity',
      path: 'projects/exui-common-lib/src/lib/components/user-list/user-list.component.spec.ts',
      renderContract: 'CommonLib current-template parity renders the GOV.UK table-head class on the user-list header',
      occurrences: [
        [44, 'should create', 'mapped', [userKeys]],
        [48, 'should call onUserClick when the link clicked', 'mapped', [userClick, userKeys, userIdentity]]
      ]
    },
    {
      id: 'commonlib-primary-navigation-shell',
      path: 'projects/exui-common-lib/src/lib/gov-ui/components/hmcts-primary-navigation/hmcts-primary-navigation.component.spec.ts',
      renderContract: 'CommonLib current-template parity renders markup-like primary-navigation labels as literal text',
      occurrences: [
        [40, 'should create', 'mapped', [navigation]],
        [44, 'should have the hmcts-primary-navigation element', 'mapped', [navigation]]
      ]
    }
  ];
  const templateDeltas = ledger.groups.find(item => item.id === 'common-current-template-deltas');
  for (const { id, path, renderContract, occurrences } of groups) {
    const group = ledger.groups.find(item => item.id === id);
    const source = group.legacy.find(item => item.path === path);
    const overlaySource = overlay.testFiles.find(item => item.path === path);
    assert.ok(group.evidence.includes(`${ledger.sources.common.repository}/blob/${currentPin}/${path}`), id);
    assert.equal(source.sourceSpecSha256, overlaySource.sourceSpecSha256, id);
    assert.deepEqual(source.caseInventory, { active: 2, skipped: 0 }, id);
    assert.deepEqual(source.scenarios, occurrences.map(([, title]) => title), id);
    assert.deepEqual(source.caseMappings.map(item => [
      item.sourceLine, item.sourceScenario, item.status,
      item.coreIds.map(coreId => typeof coreId === 'string' ? coreId : coreId.title)
    ]), occurrences, id);
    for (const mapping of source.caseMappings) {
      for (const coreId of mapping.coreIds) {
        const sameId = other => JSON.stringify(other) === JSON.stringify(coreId);
        const ref = group.core.find(item => sameId(item.id));
        assert.ok(ref, mapping.sourceScenario);
        assert.ok(inventory[ref.lane].required.some(sameId), mapping.sourceScenario);
      }
    }
    assert.ok(templateDeltas.core.some(item => item.lane === 'editorUnit' && item.id === renderContract), id);
    assert.ok(inventory.editorUnit.required.includes(renderContract), id);
  }
});

test('CommonLib GOV date and field controls map every pinned source case to required Core evidence', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const expected = [
    ['common-gov-date-validation-lifecycle', 'projects/exui-common-lib/src/lib/gov-ui/components/gov-uk-date/gov-uk-date.component.spec.ts', 'aaa99d82a6f8f8d79839d85b08c917ad34c5502aa5524c94f73bc84258ceb697', 23],
    ['common-gov-fieldset-input-error-rendering', 'projects/exui-common-lib/src/lib/gov-ui/components/gov-uk-fieldset/gov-uk-fieldset.component.spec.ts', '0a154146065aa895d3c578854cb4fdf242ddda044ace27917c78f8005be95df2', 3],
    ['common-gov-fieldset-input-error-rendering', 'projects/exui-common-lib/src/lib/gov-ui/components/gov-uk-error-message/gov-uk-error-message.component.spec.ts', '0ddf6b1d8430170f79467ac16fac1329daff0989f6fbd13f67dc36e22a294f95', 3],
    ['common-gov-fieldset-input-error-rendering', 'projects/exui-common-lib/src/lib/gov-ui/components/gov-uk-input/gov-uk-input.component.spec.ts', 'bb7b57c225911d18135d145f3dc4c2f13949f5b05c7a7b9dcf23587b39f58744', 2]
  ];
  const packageContract = 'package.gov-controls-graphs';

  for (const [groupId, path, hash, active] of expected) {
    const group = ledger.groups.find(item => item.id === groupId);
    const source = group?.legacy.find(item => item.path === path);
    assert.equal(source?.sourceSpecSha256, hash, String(path));
    assert.deepEqual(source?.caseInventory, { active, skipped: 0 }, String(path));
    assert.equal(source?.caseMappings?.length, active, `${path}: every active source case needs an explicit mapping`);
    assert.deepEqual(source.caseMappings.map(item => item.sourceScenario), source.scenarios, `${path}: mappings must preserve source order and identity`);

    const requiredIds = new Set(group.core.map(item => typeof item.id === 'string' ? item.id : item.id.title));
    for (const mappingCase of source.caseMappings) {
      assert.equal(mappingCase.status, 'mapped', `${path}: ${mappingCase.sourceScenario}`);
      assert.ok(mappingCase.coreIds.length, `${path}: ${mappingCase.sourceScenario} needs Core evidence`);
      for (const id of mappingCase.coreIds) {
        assert.ok(requiredIds.has(id), `${groupId}: ${id} is not listed as Core evidence`);
      }
    }
  }

  const controls = ledger.groups.find(item => item.id === 'common-gov-fieldset-input-error-rendering');
  assert.ok(controls.entryPoints.includes('@hmcts/rpx-xui-core-lib/ui/form-group'));
  assert.ok(controls.core.some(item => item.lane === 'package' && item.id === packageContract));
  assert.ok(inventory.package.required.includes(packageContract));
});

test('CommonLib reference-data browser journeys map to required rendered Core contracts without covering other service-contract-b cases', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const contracts = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const featureMap = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  const sourcePath = 'e2e/src/service-contract-b.spec.ts';
  const sourceHash = '2d05e33f729a95753994ee591164cf9ae2494fbe60bc0b489fc0c501d73c2f66';
  const file = 'tests/browser/reference-data-contracts/reference-data-contracts.spec.mjs';
  const sourceScenarios = [
    'reference-data services render the intercepted response bodies',
    'malformed 4xx reference-data payloads produce an explicit error state',
    'reference-data location cache is reused and resets for a new service instance',
    'reference-data location cache coalesces concurrent requests',
    'reference-data location fallback preserves successful results when one service code returns 4xx',
  ];
  const browserTitles = [
    'reference data renders the intercepted region, service and location responses',
    'malformed 4xx reference-data payloads render an explicit error state',
    'reference data location cache is reused and resets after page reload',
    'reference data location cache coalesces concurrent rendered requests',
    'reference data location fallback renders successful results when another service code returns 4xx',
  ];
  const group = ledger.groups.find(item => item.id === 'common-service-contract-b-reference-data-cache');
  const source = ledger.sources.common.testFiles.find(item => item.path === sourcePath);
  assert.equal(ledger.sources.common.revision, 'eb3300b6ea5f8a120ca3b72ba5d00cb8593b0d5e');
  assert.equal(source?.disposition, 'partial');
  assert.equal(source?.sourceSpecSha256, sourceHash);
  assert.deepEqual(source?.caseInventory, { active: 10, skipped: 0 });
  assert.match(source?.rationale ?? '', /two task lookup journeys map/i);
  assert.match(source?.rationale ?? '', /two interceptor-specific payload\/fallback journeys remain partial/i);
  assert.deepEqual(group?.legacy[0]?.scenarios, sourceScenarios);
  assert.deepEqual(group?.legacy[0]?.caseMappings.map(item => item.sourceScenario), sourceScenarios);
  assert.ok(group.legacy[0].caseMappings.every(item => item.status === 'mapped' && item.coreIds.length));
  assert.ok(group.core.some(item => item.lane === 'refDataUnit' && item.id === 'reference data location cache resets for a new service instance'));
  for (let i = 0; i < browserTitles.length; i += 1) {
    const browser = { projectName: 'chromium', title: browserTitles[i], file };
    assert.ok(contracts.browser.required.some(item => item.projectName === browser.projectName && item.title === browser.title
      && item.file === browser.file && item.feature === 'commonlib-reference-data'));
    assert.ok(group.core.some(item => item.lane === 'browser' && JSON.stringify(item.id) === JSON.stringify(browser)));
    assert.ok(featureMap.features.some(feature => feature.feature === 'commonlib-reference-data'
      && feature.contracts.browser?.some(item => item.projectName === browser.projectName && item.title === browser.title)));
    assert.ok(group.legacy[0].caseMappings[i].coreIds.includes(browser.title));
  }
  assert.equal(group.owner.acceptance, 'pending');
  assert.equal(group.consumerAcceptance, 'pending');
  assert.ok(group.gaps.some(gap => /tracked in the separate task-contracts group/.test(gap)));
  assert.ok(group.gaps.some(gap => /real consumer imports\/provider wiring/.test(gap)));
  const hostRoute = readFileSync(new URL('../apps/test-host/main.ts', import.meta.url), 'utf8');
  const hostIndex = readFileSync(new URL('../apps/test-host/index.html', import.meta.url), 'utf8');
  assert.match(hostRoute, /path === '\/reference-data-contracts'.*reference-data-contracts/);
  assert.match(hostIndex, /<core-reference-data-contracts-host><\/core-reference-data-contracts-host>/);
});

test('CommonLib task lookup scenarios map only public Core behavior and preserve interceptor gaps', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const contracts = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const featureMap = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  const sourcePath = 'e2e/src/service-contract-b.spec.ts';
  const sourceHash = '2d05e33f729a95753994ee591164cf9ae2494fbe60bc0b489fc0c501d73c2f66';
  const feature = 'commonlib-task-contracts';
  const file = 'tests/browser/common-task-contracts/common-task-contracts.spec.mjs';
  const titles = [
    'task-name cache invalidation requests and renders fresh data',
    'TaskService propagates task-name 408 to its caller',
    'work-type search cancels a stale request and keeps the latest result',
  ];
  const sourceScenarios = [
    'task-name cache invalidation requests and renders fresh data',
    'task-name timeout response preserves status and exposes the interceptor message',
    'work-type search keeps the latest response when the earlier request is cancelled',
    'HTTP interceptor exposes a message payload from a 4xx response',
    'HTTP interceptor falls back to a stable state for a malformed 4xx payload',
  ];
  const group = ledger.groups.find(item => item.id === 'common-service-contract-b-task-lookups-and-interceptor');
  const source = ledger.sources.common.testFiles.find(item => item.path === sourcePath);
  assert.equal(ledger.sources.common.revision, 'eb3300b6ea5f8a120ca3b72ba5d00cb8593b0d5e');
  assert.equal(source?.disposition, 'partial');
  assert.equal(source?.sourceSpecSha256, sourceHash);
  assert.deepEqual(source?.caseInventory, { active: 10, skipped: 0 });
  assert.match(source?.rationale ?? '', /two task lookup journeys map/i);
  assert.match(source?.rationale ?? '', /two interceptor-specific payload\/fallback journeys remain partial/i);
  assert.deepEqual(group?.legacy[0]?.scenarios, sourceScenarios);
  assert.deepEqual(group?.legacy[0]?.caseMappings.map(item => item.sourceScenario), sourceScenarios);
  assert.deepEqual(group.legacy[0].caseMappings.map(item => item.status), ['mapped', 'partial', 'mapped', 'partial', 'partial']);
  assert.deepEqual(group.legacy[0].caseMappings[3].coreIds, []);
  assert.deepEqual(group.legacy[0].caseMappings[4].coreIds, []);
  assert.match(group.legacy[0].caseMappings[1].note, /does not claim message parity/i);
  assert.match(group.legacy[0].caseMappings[3].note, /no equivalent public interceptor contract/i);
  assert.equal(group.owner.acceptance, 'pending');
  assert.equal(group.consumerAcceptance, 'pending');
  for (const title of titles) {
    const browser = { projectName: 'chromium', title, feature, file };
    assert.ok(contracts.browser.required.some(item => item.projectName === browser.projectName && item.title === browser.title
      && item.file === browser.file && item.feature === browser.feature));
    assert.ok(group.core.some(item => item.lane === 'browser' && item.id.title === title && item.id.file === file));
    assert.ok(featureMap.features.some(item => item.feature === feature
      && item.contracts.browser?.some(contract => contract.projectName === browser.projectName && contract.title === title)));
  }
  const hostRoute = readFileSync(new URL('../apps/test-host/main.ts', import.meta.url), 'utf8');
  const hostIndex = readFileSync(new URL('../apps/test-host/index.html', import.meta.url), 'utf8');
  assert.match(hostRoute, /path === '\/common-task-contracts'.*common-task-contracts/);
  assert.match(hostIndex, /<core-common-task-contracts-host><\/core-common-task-contracts-host>/);
});

test('the pinned Node-lib test-file inventory is mapped or explicitly retired', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const expected = /** @type {Array<[string, string, number, number, 'mapped' | 'retired']>} */ ([
    ['src/auth/models/strategy.class.spec.ts', '5c81b584e171fece7788a87bb941c40f4d326a1a48d80c66231fe9133d749cd4', 4, 0, 'mapped'],
    ['src/auth/oauth2/models/XUIOAuth2Strategy.class.spec.ts', 'a63b6334e5c36bfb4f6c68f53fa8c05252928a700a78a1f23d3c82062cddc018', 1, 0, 'mapped'],
    ['src/auth/oauth2/models/oauth2.class.spec.ts', 'e261f12d1a4399de225815de4e8a32273166167507d3bb211193eb7b03ecc7d2', 14, 0, 'mapped'],
    ['src/auth/oidc/models/openid.class.spec.ts', '26424394ca33298795f661f5d44a27fa96992cddbe5eb99eb506382d253163b7', 20, 29, 'mapped'],
    ['src/auth/s2s/s2s.class.spec.ts', '2308e598a9398b2a63bcf72e684019d73eddf005576e2ae46b816a93f538140f', 11, 0, 'mapped'],
    ['src/common/models/xuiNode.class.spec.ts', 'fea0cb970d75338308e90f237f5cfcce10acd47ed0d0cacdfc67992efc49f8c8', 9, 0, 'mapped'],
    ['src/common/util/arrayPatternMatch.spec.ts', '5ab35e4f2badf7d771d8a2e43bf8f18df74b4cc7f1d857318a0955b8a46af65b', 3, 0, 'mapped'],
    ['src/common/util/contentSecurityPolicy.spec.ts', '242b4ed2e4417cdd06ffc939a2673d0b0827861e7e29d646051b9676fe82f5d4', 1, 0, 'mapped'],
    ['src/common/util/csp.spec.ts', '2312e47ed4fc6555a200af698eea9d0dd42b99e5b5f09ef7af3e46dad972da43', 6, 0, 'mapped'],
    ['src/common/util/debug.logger.spec.ts', 'b24ad8274a3c5b2861cfa0703dba073e019dcb37fa4001a8dfa53a9ed592aa01', 1, 0, 'mapped'],
    ['src/common/util/hasKey.spec.ts', 'c5e79806c2ec78ee50c5afc18805a9d7e4ce5124f00d9bab31e5f7a367f5ff45', 1, 0, 'mapped'],
    ['src/common/util/sortArray.spec.ts', '9c7de528cc137559d1bfc1ed23ee395935bc1e1d69f347edb8607b97b4877cb5', 1, 0, 'mapped'],
    ['src/common/util/stringPatternMatch.spec.ts', '249248dbeba99e6d9832a9b9b611f0fb27cf7cc8b52d592d24d4f1e8d1e852e5', 4, 0, 'mapped'],
    ['src/common/util/userTimeout.spec.ts', '1a7beec1c0757ba321e2a456fe1dd811be7530cec97e9cd7253cede4e868da91', 8, 0, 'mapped'],
    ['src/index.spec.ts', 'a408acfe97fcded92b077c73db0b9939d1f7c889853787d1f364e91fef8fee97', 1, 0, 'retired'],
    ['src/session/models/fileSessionStore.class.spec.ts', 'f45e72d37f7b393e4912663fcf21de7679f82cd09aa3569c96810c0ba48d7a03', 1, 0, 'mapped'],
    ['src/session/models/redisSessionStore.class.spec.ts', '0c6081167144725fac68bd6cd8d1ce9178b40cb2295c12d7344afff19390e868', 19, 0, 'mapped'],
  ]);
  const records = ledger.sources.node.testFiles;
  assert.ok(Array.isArray(records), 'Node source inventory must be recorded');
  assert.equal(ledger.sources.node.revision, '1e404174151e4c341f527a71d13b61c705cfe039');
  assert.deepEqual(records.map(record => record.path).sort(), expected.map(([path]) => path).sort());

  const nodeGroups = ledger.groups.filter(group => group.family === 'node');
  const behaviorMapped = new Set(nodeGroups
    .filter(group => group.disposition !== 'retire')
    .flatMap(group => group.legacy.map(legacy => legacy.path)));
  const dispositions = new Map(nodeGroups.flatMap(group => group.legacy.map(legacy => [legacy.path, group.disposition])));
  for (const [path, sourceSpecSha256, active, skipped, disposition] of expected) {
    const record = records.find(candidate => candidate.path === path);
    assert.equal(record?.sourceSpecSha256, sourceSpecSha256, `${path}: pinned source hash`);
    assert.deepEqual(record?.caseInventory, { active, skipped }, `${path}: pinned active/skipped case count`);
    assert.equal(record?.disposition, disposition, `${path}: inventory disposition`);
    if (disposition === 'mapped') assert.ok(behaviorMapped.has(path), `${path}: missing behavior group`);
    else {
      assert.ok(record?.rationale?.trim(), `${path}: retirement rationale`);
      assert.equal(dispositions.get(path), 'retire', `${path}: retirement must have a ledger disposition`);
    }
  }
  assert.equal(expected.reduce((total, [, , active]) => total + active, 0), 105, 'all active pinned Node test cases are counted');
  assert.equal(expected.reduce((total, [, , , skipped]) => total + skipped, 0), 29, 'all skipped pinned Node test cases are counted separately');
  for (const group of nodeGroups) {
    for (const legacy of group.legacy) assert.ok(records.some(record => record.path === legacy.path), `${legacy.path}: missing from pinned inventory`);
  }
});

test('Node Strategy current source maps both login session rotation variants', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const revision = '15e12928c0c838aa4d830427bdca53e918725e65';
  const path = 'src/auth/models/strategy.class.spec.ts';
  const hash = '6c28e5058e13322624dcbc05db6e3a37396eee94d59a381feb0220915768e110';
  const node = ledger.sources.node;
  const records = node.sourceOverlays.find(overlay => overlay.revision === revision)?.testFiles;
  const group = ledger.groups.find(item => item.id === 'node-strategy-login-session-rotation');
  const source = group?.legacy[0];
  const historical = ledger.groups.find(item => item.id === 'node-log-extension-privacy');
  const corePath = 'projects/core-lib/node/server/auth/models/strategy.class.spec.ts';
  const cases = [false, true].map(reauthentication => ({
    sourceScenario: `rotates the session and rejects the old cookie on login (reauthentication: ${reauthentication})`,
    coreId: `${corePath} rotates session state on successful login (reauthentication: ${reauthentication})`
  }));
  const caseInventory = { active: 6, skipped: 0 };

  assert.equal(records?.length, 1, 'only the changed Node source spec is overlaid');
  const current = node.testFiles.map(record => record.path === path ? records[0] : record);
  assert.equal(current.reduce((sum, record) => sum + record.caseInventory.active, 0), 107);
  assert.equal(current.reduce((sum, record) => sum + record.caseInventory.skipped, 0), 29);
  assert.deepEqual([records?.[0]?.path, records?.[0]?.sourceSpecSha256, records?.[0]?.caseInventory, records?.[0]?.disposition],
    [path, hash, caseInventory, 'mapped']);
  assert.deepEqual([source?.path, source?.runner, source?.sourceSpecSha256, source?.caseInventory],
    [path, `Pinned Node Lib Jest source at ${revision}`, hash, caseInventory]);
  assert.deepEqual(source.scenarios, cases.map(({ sourceScenario }) => sourceScenario));
  assert.deepEqual(source.caseMappings, cases.map(({ sourceScenario, coreId }) => ({
    sourceScenario, sourceLine: 136, status: 'mapped', coreIds: [coreId]
  })));
  assert.deepEqual(group.core, cases.map(({ coreId }) => ({ lane: 'nodeServerUnit', id: coreId })));
  assert.equal(historical?.legacy?.[0]?.scenarios.length, 4, 'unchanged privacy and SSO source cases retain their group');
  assert.ok(cases.every(({ coreId }) => inventory.nodeServerUnit.required.includes(coreId)));
  const feature = mapping.suiteGroups.find(item => item.feature === 'Node authentication strategy');
  assert.equal(feature?.lane, 'nodeServerUnit');
  assert.ok(feature.suiteTokens.includes(corePath));
  assert.match(group.gaps.join(' '), /in-memory session storage.*deployed session stores.*consumer acceptance/);
  assert.equal(group.owner.acceptance, 'pending');
  assert.equal(group.consumerAcceptance, 'pending');
});

test('Node CSP provider mapping uses direct and packed policy identity evidence', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const sourcePath = 'src/common/util/contentSecurityPolicy.spec.ts';
  const sourceHash = '242b4ed2e4417cdd06ffc939a2673d0b0827861e7e29d646051b9676fe82f5d4';
  const group = ledger.groups.find(item => item.id === 'node-content-security-policy-contracts');
  const source = group?.legacy.find(item => item.path === sourcePath);
  const scenario = 'should correctly call the content security policy';
  const directId = 'projects/core-lib/node/server/security/csp.spec.ts csp middleware getContentSecurityPolicy passes the existing policy object and returns the provider result';
  const packageId = 'package.node-security-consumer-contracts';
  const directivesId = 'Node security policy retains required directives and requires nonces for analytics scripts';
  const sourceUrl = `${ledger.sources.node.repository}/blob/${ledger.sources.node.revision}/${sourcePath}`;

  assert.deepEqual([source?.sourceSpecSha256, source?.caseInventory], [sourceHash, { active: 1, skipped: 0 }]);
  assert.ok(group?.evidence.includes(sourceUrl));
  assert.deepEqual(source?.caseMappings.map(({ sourceScenario, status, coreIds }) => [sourceScenario, status, coreIds]),
    [[scenario, 'mapped', [directId, packageId]]]);
  for (const [lane, id] of [['nodeServerUnit', directId], ['package', packageId], ['nodeUnit', directivesId]]) {
    assert.ok(inventory[lane].required.includes(id));
    assert.ok(group.core.some(item => item.lane === lane && item.id === id));
  }
  assert.match(group.gaps.join(' '), /nonce-based analytics policy/i);
  assert.equal(group.owner.acceptance, 'pending');
  assert.equal(group.consumerAcceptance, 'pending');
});

test('Node OIDC active source cases map once to registered Core contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const contracts = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const sourcePath = 'src/auth/oidc/models/openid.class.spec.ts';
  const sourceHash = '26424394ca33298795f661f5d44a27fa96992cddbe5eb99eb506382d253163b7';
  const activeScenarios = [
    'OIDC Auth',
    'OIDC configure strategy',
    'OIDC configure serializeUser',
    'OIDC configure deserializeUser',
    'OIDC jwTokenExpired',
    'OIDC configure initializePassport',
    'OIDC configure initializeSession',
    'OIDC OptionsMapper',
    'test validateOptions',
    'OIDC verifyLogin error Path',
    'OIDC verifyLogin happy Path with no subscription',
    'OIDC verifyLogin happy Path with subscription',
    'OIDC verifyLogin clears session and redirects to access denied when roles do not match',
    'OIDC discoverIssuer',
    'OIDC discover',
    'OIDC authenticate when authenticated but session and client not initialised',
  ];
  const loginStateScenarios = [
    'OIDC loginHandler',
    'OIDC loginHandler with session',
    'OIDC loginHandler passes single-string login_hint with generated state',
    'OIDC loginHandler ignores non-string login_hint values',
  ];
  const source = ledger.sources.node.testFiles.find(item => item.path === sourcePath);
  const group = ledger.groups.find(item => item.id === 'node-oidc-active-configuration-and-verification');
  const legacy = group?.legacy.find(item => item.path === sourcePath);
  const loginStateGroup = ledger.groups.find(item => item.id === 'node-login-state-persistence-boundary');
  const loginStateLegacy = loginStateGroup?.legacy.find(item => item.path === sourcePath);
  const required = new Set(contracts.nodeServerUnit.required);
  const expectedEvidenceUrl = `https://github.com/hmcts/rpx-xui-node-lib/blob/${ledger.sources.node.revision}/${sourcePath}`;
  const oidcEvidenceUrls = ledger.groups.flatMap(item => item.evidence ?? []).filter(url => url.includes(`/${sourcePath}`));

  assert.equal(ledger.sources.node.revision, '1e404174151e4c341f527a71d13b61c705cfe039');
  assert.ok(oidcEvidenceUrls.length > 0);
  assert.ok(oidcEvidenceUrls.every(url => url === expectedEvidenceUrl), 'OIDC source evidence URLs use the exact pinned Node revision');
  assert.deepEqual([source?.sourceSpecSha256, source?.caseInventory, source?.disposition], [sourceHash, { active: 20, skipped: 29 }, 'mapped']);
  assert.equal(activeScenarios.length + loginStateScenarios.length, source?.caseInventory.active, 'all active source cases are assigned once across the two groups');
  assert.deepEqual([legacy?.sourceSpecSha256, legacy?.caseInventory], [sourceHash, { active: 20, skipped: 29 }]);
  assert.deepEqual(legacy?.scenarios, activeScenarios, 'the configuration group maps its 16 active OIDC source cases in order');
  assert.match(group?.contract ?? '', /loginHandler cases are mapped in the login-state group/i);
  assert.match(legacy?.runner ?? '', /Node Lib 1e404174151e4c341f527a71d13b61c705cfe039/);
  assert.match(loginStateLegacy?.runner ?? '', /Node Lib 1e404174151e4c341f527a71d13b61c705cfe039/);

  const expectedCoreIds = activeScenarios.map(title => `projects/core-lib/node/server/auth/oidc/models/openid.class.spec.ts ${title}`);
  assert.deepEqual(group?.core.map(item => item.id), expectedCoreIds, 'each active source case has its exact Core counterpart');
  assert.ok(group?.core.every(item => item.lane === 'nodeServerUnit'));
  for (const coreId of expectedCoreIds) assert.ok(required.has(coreId), `${coreId}: Core contract is required`);

  const loginStateCoreIds = loginStateScenarios.map(title => `projects/core-lib/node/server/auth/oidc/models/openid.class.spec.ts ${title}`);
  assert.deepEqual(loginStateLegacy?.scenarios, loginStateScenarios, 'login-state group owns all four OIDC loginHandler source cases');
  assert.ok(loginStateCoreIds.every(coreId => loginStateGroup.core.some(item => item.lane === 'nodeServerUnit' && item.id === coreId)));
  for (const coreId of loginStateCoreIds) assert.ok(required.has(coreId), `${coreId}: Core contract is required`);
});

test('active Node source assertions have one canonical behavior mapping', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const mappedCases = new Map();
  for (const group of ledger.groups.filter(item => item.family === 'node' && item.disposition !== 'retire')) {
    for (const legacy of group.legacy) {
      if (legacy.caseInventory?.active === 0) continue;
      const scenarios = legacy.caseMappings
        ? legacy.caseMappings.filter(mapping => mapping.status !== 'skipped').map(mapping => mapping.sourceScenario)
        : legacy.scenarios ?? [];
      for (const scenario of scenarios) {
        const key = `${legacy.path} | ${scenario}`;
        assert.ok(!mappedCases.has(key), `${key} is mapped by both ${mappedCases.get(key)} and ${group.id}`);
        mappedCases.set(key, group.id);
      }
    }
  }
});

test('Node OIDC disabled source cases remain skipped in the pinned crosswalk', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const contracts = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const sourcePath = 'src/auth/oidc/models/openid.class.spec.ts';
  const sourceHash = '26424394ca33298795f661f5d44a27fa96992cddbe5eb99eb506382d253163b7';
  const scenarios = [
    'OIDC authenticate when authenticated but session and client initialised',
    'OIDC initialiseStrategy',
    'test createNewStrategy',
    'Should return an object from getClientFromIssuer()',
    'makeAuthorization() Should make an authorisation string',
    'urlFromToken ',
    'getAuthorization',
    'getEvents ',
    'emitIfListenersExist with no listeners',
    'emitIfListenersExist with listeners',
    'configure with useRoutes',
    'configure without useRoutes',
    'getClient',
    'getUrlFromOptions',
    'getRequestBody',
    'getUrlFromOptions without routeCredential',
    'getRequestBody without routeCredential',
    'generateToken',
    'isRouteCredentialNeeded true',
    'isRouteCredentialNeeded false'
  ];
  const source = ledger.sources.node.testFiles.find(item => item.path === sourcePath);
  const group = ledger.groups.find(item => item.id === 'node-oidc-disabled-source-case-crosswalk');
  const legacy = group?.legacy.find(item => item.path === sourcePath);
  const required = new Set(contracts.nodeServerUnit.required);

  assert.equal(ledger.sources.node.revision, '1e404174151e4c341f527a71d13b61c705cfe039');
  assert.deepEqual([source?.sourceSpecSha256, source?.caseInventory, source?.disposition], [sourceHash, { active: 20, skipped: 29 }, 'mapped']);
  assert.deepEqual([legacy?.sourceSpecSha256, legacy?.caseInventory], [sourceHash, { active: 0, skipped: 20 }]);
  assert.deepEqual(legacy?.scenarios, scenarios);
  assert.deepEqual(legacy?.caseMappings.map(item => item.sourceScenario), scenarios);
  assert.ok(legacy?.caseMappings.every(item => item.status === 'partial' && item.coreIds.length === 1));
  assert.match(legacy?.caseMappings[0].note ?? '', /source case is not executed/);
  assert.match(group?.rationale ?? '', /cross-reference evidence only/i);
  assert.ok(group?.gaps.some(gap => /remain skipped/i.test(gap)));
  for (const mapping of legacy?.caseMappings ?? []) {
    assert.ok(required.has(mapping.coreIds[0]), mapping.sourceScenario + ': counterpart must already be required in Core');
  }
  assert.deepEqual(group?.core.map(item => item.id).sort(), legacy?.caseMappings.flatMap(item => item.coreIds).sort());
  assert.equal(new Set(legacy?.caseMappings.flatMap(item => item.coreIds)).size, scenarios.length);
});

test('Translation host HTTP interceptor evidence uses a pinned runtime module and its dedicated lane', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const requiredEditorSpecs = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const id = 'canonical translation provider scope applies the host HTTP interceptor to a Welsh request from a child translation module';
  const path = 'projects/rpx-xui-translation/src/lib/rpx-translation.module.ts';
  const group = ledger.groups.find(item => item.id === 'translation-host-http-interceptor');
  const feature = mapping.features.find(item => item.feature === 'Translation');

  assert.equal(group?.legacy.length, 1);
  const [source] = group.legacy;
  assert.deepEqual([source.path, source.sourceFileSha256], [path, 'e76fd9c46d9f4387e7265df4b1511018d72731c4826eea668406f6c226697cf3']);
  assert.equal(source.caseInventory, undefined);
  assert.equal(source.caseMappings, undefined);
  assert.ok(!ledger.sources.translation.testFiles.some(item => item.path === path));
  assert.deepEqual(group.core, [{ lane: 'i18nUnit', id }]);
  assert.equal(inventory.i18nUnit.required.filter(item => item === id).length, 1);
  assert.equal(feature?.contracts.i18nUnit.filter(item => item === id).length, 1);
  assert.ok(!requiredEditorSpecs.includes(id));
  assert.ok(!inventory.editorUnit.required.includes(id));
  assert.ok(group.evidence.includes('https://github.com/hmcts/rpx-xui-translation/blob/b0ddc3853739d385d4a3fbf0fe43ccb4ed413c88/projects/rpx-xui-translation/src/lib/rpx-translation.module.ts#L7-L25'));
  assert.ok(group.evidence.includes('https://github.com/hmcts/rpx-xui-manage-organisations/blob/8a368bf387f05f9daddd6458889c648a6c08346c/src/app/app.module.ts#L91-L98'));
  assert.ok(group.evidence.includes('https://github.com/hmcts/rpx-xui-manage-organisations/blob/8a368bf387f05f9daddd6458889c648a6c08346c/src/shared/modules/loader/loader.module.ts#L17-L22'));
  assert.match(group.rationale, /preserved the request and reply but removed the marker/);
  assert.ok(group.gaps.some(gap => /Real consumer installation.*package identity.*live translation endpoint/.test(gap)));
  assert.equal(group.owner.acceptance, 'pending');
  assert.equal(group.consumerAcceptance, 'pending');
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

  const references = ledger.groups.filter(group => group.family === 'translation').flatMap(group => group.legacy);
  const referencedTestFiles = new Set(references.filter(source => !source.sourceFileSha256).map(source => source.path));
  assert.deepEqual([...referencedTestFiles].sort(), expectedFiles);

  const browserCrosswalk = ledger.groups.find(group => group.id === 'translation-native-and-browser-source-crosswalk');
  const expectedBrowserDispositions = [
    ['playwright_tests/smoke/translation-language.spec.ts', 'mapped'],
    ['playwright_tests/accessibility/translation-demo.a11y.spec.ts', 'partial']
  ];
  for (const [path, disposition] of expectedBrowserDispositions) {
    const record = records.find(item => item.path === path);
    const crosswalk = browserCrosswalk.legacy.find(item => item.path === path);
    assert.equal(record.sourceSpecSha256, crosswalk.sourceSpecSha256);
    assert.deepEqual(record.caseInventory, crosswalk.caseInventory);
    assert.equal(record.disposition, disposition, path);
    assert.deepEqual(crosswalk.scenarioMappings.map(item => item.status), [disposition, disposition], path);
  }
});

test('Translation null Yes/No source input maps to the Core source TypeError contract', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const sourcePath = 'projects/rpx-xui-translation/src/lib/rpx-translation.service.spec.ts';
  const sourceHash = 'eb4c748ba033a236f4816e2f8a0f4d53693228eb210dc3d93960dddb509043b4';
  const sourceScenario = 'rejects null outside the string-only Yes/No input contract';
  const coreId = 'RpxTranslationService Null/Undefined handling rejects null Yes/No input with the source TypeError contract';
  const group = ledger.groups.find(item => item.id === 'translation-service-source-case-crosswalk');
  const source = group?.legacy.find(item => item.path === sourcePath);
  const sourceCase = source?.caseMappings.find(item => item.sourceScenario === sourceScenario);
  const inventoryRecord = ledger.sources.translation.testFiles.find(item => item.path === sourcePath);
  const translationFeature = mapping.features.find(item => item.feature === 'Translation');

  assert.equal(source?.sourceSpecSha256, sourceHash);
  assert.deepEqual(inventoryRecord?.caseInventory, { active: 26, skipped: 0 });
  assert.deepEqual([sourceCase?.sourceLine, sourceCase?.coreId, sourceCase?.status], [230, coreId, 'mapped']);
  assert.equal(inventory.i18nUnit.required.filter(item => item === coreId).length, 1);
  assert.equal(translationFeature?.contracts.i18nUnit.filter(item => item === coreId).length, 1);
  assert.match(inventoryRecord?.rationale ?? '', /all 26 pinned Translation service cases map.*including the source TypeError behavior/i);
  assert.doesNotMatch(inventoryRecord?.rationale ?? '', /null Yes\/No input remains owner-gated/i);
});

test('Translation helper and request crosswalks keep late-subscriber evidence separate', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const helperPath = 'projects/rpx-xui-translation/src/lib/helpers/replace-placeholders/replace-placeholders.helper.spec.ts';
  const requestPath = 'projects/rpx-xui-translation/src/lib/rpx-translation.requests.spec.ts';
  const requestContractPath = new URL('./i18n/lib/rpx-translation.requests.spec.ts', import.meta.url);
  const overlapContractPath = new URL('./i18n/lib/rpx-translation.overlap.spec.ts', import.meta.url);
  const requestContractSource = readFileSync(requestContractPath, 'utf8');
  const overlapContractSource = readFileSync(overlapContractPath, 'utf8');
  const helperInventory = ledger.groups.find(group => group.id === 'translation-placeholder-repeated-and-unknown');
  const helperSource = helperInventory?.legacy.find(source => source.path === helperPath);
  const aggregate = ledger.groups.find(group => group.id === 'translation-native-and-browser-source-crosswalk');
  const requests = ledger.groups.find(group => group.id === 'translation-request-coalescing');
  const late = ledger.groups.find(group => group.id === 'translation-replacement-and-late-request-composition');
  const lateScenario = 'shares an in-flight request with a late subscriber and normalized alias';
  const expectedRequestContracts = [
    'RpxTranslationService request lifecycle shares an already-dispatched request with a late exact-phrase subscriber',
    'RpxTranslationService overlapping batches keeps a queued second batch after an in-flight success',
    'RpxTranslationService overlapping batches keeps a queued second batch after an in-flight failure'
  ];

  assert.equal(helperSource?.sourceSpecSha256, '3c9897fffcab02241260d38137adb83eca573f5bc25d7a5aaca679d4bfc45151');
  assert.deepEqual(helperSource?.caseInventory, { active: 11, skipped: 0 });
  assert.equal(helperSource?.scenarioMappings.length, 11);
  assert.ok(helperSource?.scenarioMappings.every(mapping => mapping.status === 'mapped' && mapping.core.length > 0));
  assert.deepEqual(helperSource?.scenarioMappings.map(mapping => mapping.sourceScenario), helperSource?.scenarios);
  assert.deepEqual(new Set(helperSource?.scenarioMappings.flatMap(mapping => mapping.core.map(contract => contract.id))),
    new Set(helperInventory?.core.map(contract => contract.id)));
  assert.equal(ledger.groups.filter(group => group.legacy.some(source => source.path === helperPath)).length, 1,
    'each placeholder-helper source case has one occurrence-level group');
  assert.equal(aggregate?.legacy.some(source => source.path === helperPath || source.path === requestPath), false,
    'aggregate Translation evidence excludes paths with dedicated case crosswalks');
  assert.equal(ledger.groups.some(group => group.id === 'translation-empty-map-exact-spacing'), false,
    'the exact-spacing case is owned by the placeholder-helper crosswalk');
  assert.equal(ledger.groups.flatMap(group => group.core)
    .filter(contract => helperInventory?.core.some(helperContract => helperContract.id === contract.id)).length,
  helperInventory?.core.length, 'placeholder-helper Core IDs occur once in the crosswalk');

  const requestSource = requests?.legacy.find(source => source.path === requestPath);
  assert.deepEqual(requestSource?.scenarios, ['batches distinct phrases and deduplicates repeated subscriptions and normalized aliases']);
  assert.deepEqual(requests?.core.map(contract => contract.id), [
    'RpxTranslationService request lifecycle batches distinct phrases and deduplicates repeated subscriptions and normalized aliases'
  ]);

  const lateSource = late?.legacy.find(source => source.path === requestPath);
  assert.deepEqual([lateSource?.sourceSpecSha256, lateSource?.caseInventory], [
    '9065ddc94f77bb2f0f5a7693ac8e5622097cc73a7bc4f5c1bbbc17494948c20d',
    { active: 3, skipped: 0 }
  ]);
  assert.deepEqual(lateSource?.scenarios, [lateScenario]);
  assert.equal(late?.legacy.some(source => source.path === helperPath), false, 'helper assertions have a single source crosswalk');
  assert.deepEqual(late?.core.map(contract => contract.id), expectedRequestContracts);
  assert.equal(late?.disposition, 'redesign');
  assert.deepEqual(late?.gaps, [], 'direct overlap assertions cover the normalized alias pending value');
  assert.ok(requestContractSource.includes("it('shares an already-dispatched request with a late exact-phrase subscriber'"),
    'the late exact-phrase subscriber contract remains direct and source-mapped');
  assert.ok(overlapContractSource.includes("expect(alias.at(-1)).toBe('Notice  of charge [Translation in progress]');"),
    'the in-flight normalized alias emits the source-compatible pending text');
  assert.ok(overlapContractSource.includes("expect(alias.at(-1)).toBe(outcome === 'success' ? welshNotice : notice);"),
    'the in-flight normalized alias receives the translated result or source fallback');
  assert.ok(overlapContractSource.includes('it(`keeps a queued second batch after an in-flight ${outcome}`, async () => {'),
    'the normalized alias is covered by the mapped queued-batch success and failure cases');
  assert.ok(overlapContractSource.includes('expect(requests[1].body).toEqual({ phrases: [hearing] });'),
    'the distinct queued phrase remains isolated from the shared in-flight request');
  assert.ok(overlapContractSource.includes('expect(requests.length).toBe(2);'),
    'the normalized alias shares the original request while the distinct phrase stays queued');
  const requestScenarios = ledger.groups.flatMap(group => group.legacy
    .filter(source => source.path === requestPath)
    .flatMap(source => source.scenarios));
  assert.deepEqual(requestScenarios.sort(), [
    'batches distinct phrases and deduplicates repeated subscriptions and normalized aliases',
    'shares an in-flight request with a late subscriber and normalized alias',
    'uses source fallback in production mode and allows a subsequent phrase to translate'
  ].sort());
  assert.equal(new Set(requestScenarios).size, 3, 'each active request source case appears once');
});

test('pinned Translation same-reader expiry links to the required Core Gallery Chromium case', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const sourcePath = 'playwright_tests/smoke/translation-demo.spec.ts';
  const revision = 'b0ddc3853739d385d4a3fbf0fe43ccb4ed413c88';
  const sourceHash = 'b202baf1981c3f6f1ba11a6caa3b07282955025ac63115c1d006da21931d5f37';
  const group = ledger.groups.find(item => item.id === 'translation-native-and-browser-source-crosswalk');
  const persistence = ledger.groups.find(item => item.id === 'translation-browser-persistence-and-expiry');
  const source = group?.legacy.find(item => item.path === sourcePath);
  const expiry = source?.scenarioMappings.find(item => item.sourceScenario === 'refreshes an expired Welsh cache entry instead of rendering its stale translation');
  const feature = mapping.features.find(item => item.feature === 'Translation');
  const browserId = {
    projectName: 'chromium',
    title: 'refreshes a Welsh cache entry written by Core when it has expired',
    feature: 'i18n'
  };
  const contract = { lane: 'browser', id: { ...browserId, file: 'tests/browser/i18n/parity.spec.mjs' } };

  assert.deepEqual([source?.sourceSpecSha256, source?.caseInventory], [sourceHash, { active: 7, skipped: 0 }]);
  assert.ok(group.evidence.includes(`https://github.com/hmcts/rpx-xui-translation/blob/${revision}/${sourcePath}#L161-L195`));
  assert.deepEqual([expiry?.sourceLine, expiry?.status, expiry?.core[0]], [161, 'mapped', contract]);
  assert.deepEqual(inventory.browser.required.find(item => item.title === browserId.title), contract.id);
  assert.deepEqual(feature?.contracts.browser.find(item => item.title === browserId.title), browserId);
  assert.deepEqual(group.core.find(item => item.id.title === browserId.title), contract);
  assert.deepEqual(persistence?.core.find(item => item.id.title === browserId.title), contract);
  assert.equal(expiry.core[1]?.lane, 'cacheBrowser');
  assert.equal(group.owner.acceptance, 'pending');
  assert.equal(group.consumerAcceptance, 'pending');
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
  assert.deepEqual(divergences, []);
  assert.equal(service.disposition, 'reuse');
  assert.deepEqual(service.gaps, []);
});

test('Toolkit Activity polling source cases map to required public Core contracts with redesign gaps explicit', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'toolkit-activity-polling-response-and-timing');
  const source = group?.legacy.find(item => item.path === 'projects/ccd-case-ui-toolkit/src/lib/shared/services/activity/activity.polling.service.spec.ts');
  const expectedScenarios = [
    'should access activityService for pollActivities',
    'should keep polling at the configured interval',
    'should retry failed polling requests before surfacing the error',
    'should route polling errors to pending request subjects',
    'should ignore returned activities for cases outside the current batch',
    'should not remove a newer pending request when an old subject completes',
    'should remove a pending completed subject before subscribing to the same case again',
    'should access activityService for subscribe',
    'should access activityService to post view activities',
    'should not access activityService to post view activities if disabled',
    'should access activityService to post edit activities',
    'should not access activityService to post edit activities if disabled',
    'should not access activityService for pollActivities when disabled',
    'should not access activityService for pollActivities when disabled',
    'should clear pending requests and timer after flushRequests is called',
    'should return is enabled when activity service is enabled',
    'should return is disabled when activity service is disabled',
    'should unsubscribe'
  ];

  assert.equal(group?.disposition, 'redesign');
  assert.equal(source?.sourceSpecSha256, '7c37f9d650fd4478646ce009caf1b0470d3a234fe6498f6b49a3b794325e15f2');
  assert.deepEqual(source?.caseInventory, { active: 18, skipped: 0 });
  assert.deepEqual(source?.scenarios, expectedScenarios);
  assert.deepEqual(source?.scenarioMappings.map(item => item.sourceScenario), expectedScenarios);
  assert.equal(source?.scenarioMappings[12].sourceAssertion, 'pollActivities does not call getActivities while disabled');
  assert.equal(source?.scenarioMappings[13].sourceAssertion, 'disabled subscribeToActivity does not call runOutsideAngular');

  const required = new Map([
    ['editorUnit', inventory.editorUnit.required],
    ['unit', inventory.unit.required]
  ]);
  for (const mapping of source?.scenarioMappings ?? []) {
    assert.ok(mapping.core.length > 0, `${mapping.sourceScenario}: has explicit Core disposition`);
    for (const contract of mapping.core) {
      assert.ok(required.get(contract.lane)?.includes(contract.id), `${mapping.sourceScenario}: ${contract.id} is required`);
      assert.ok(group?.core.some(candidate => candidate.lane === contract.lane && candidate.id === contract.id), `${mapping.sourceScenario}: ${contract.id} appears in the group inventory`);
    }
  }
  assert.ok(group?.gaps.some(gap => gap.includes('per-owner redesign')));
  assert.ok(group?.gaps.some(gap => gap.includes('private pollActivitiesSubscription')));

  const rendered = ledger.groups.find(item => item.id === 'toolkit-activity-rendered-presence');
  assert.equal(rendered?.legacy[0]?.caseInventory?.active, 14);
  assert.equal(rendered?.legacy[0]?.caseInventory?.skipped, 0);
});

test('CommonLib scanner, private demo interceptor and app-root specs stay outside package behavior', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const expected = new Map([
    ['e2e/accessibility/self-check/scanner.spec.ts', 5],
    ['projects/exui-common-lib/src/lib/services/http-global-interceptors/http-global-interceptor.spec.ts', 2],
    ['src/app/app.component.spec.ts', 3],
  ]);
  const references = ledger.groups.flatMap(group => group.legacy);
  for (const [path, active] of expected) {
    const record = ledger.sources.common.testFiles.find(item => item.path === path);
    assert.equal(record?.disposition, 'supporting', `${path}: reviewed non-package coverage disposition`);
    assert.deepEqual(record?.caseInventory, { active, skipped: 0 }, `${path}: source case count`);
    assert.ok(record?.rationale?.trim(), `${path}: explain supporting scope`);
    assert.equal(references.some(item => item.path === path), false, `${path}: no Core feature case is claimed`);
  }
});

test('pinned source digests are complete SHA-256 values', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const toolkit = ledger.sources.toolkit;
  assert.equal(toolkit.revision, '64356ad3baa57f6dbb5b40bd946eda80317e2f8a');
  /** @type {[string, string, number, number][]} */
  const historical = [
    ['playwright_tests/tests/flag-writer.negative.spec.ts', 'b6c7e479ba1a9162b03d6bc1cae249ba35a4e7a15395fac516c816731f03b1db', 4, 0],
    ['playwright_tests/tests/flag-writer.positive.spec.ts', 'c4d119c31b1eb29956eaaab9d606e0abab9ca9dd3769fcc08117c02362c3091c', 2, 0],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/case-editor/case-edit.spec.ts', '8f66318f97827a8236c060a0110b0f8b5ab404be61d185702dc91bd41169f930', 0, 0],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/case-flag/components/update-flag/update-flag.component.spec.ts', 'e1f7da6d11a2678d08d6bb948c1ca2197c1b89b2314d1a190294da768e2ec966', 40, 0],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/case-flag/write-case-flag-field.component.spec.ts', '07fce3efc82306e5e303c173423ba946330b6a76048a202110218405053504e3', 66, 1],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/rich-text-area/write-rich-text-area-field.component.spec.ts', 'c2f734040035394ce2f5d591c30be3cf9ce0a94d5caeefaeba9bf5769a3b6fcb', 140, 0],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/domain/work-allocation/staff-user.model.spec.ts', 'da826a7ce2c9101ef509a2f02e79c162640c52712466b99d16657bcfbb49cb05', 1, 0]
  ];
  for (const [path, hash, active, skipped] of historical) {
    const record = toolkit.testFiles.find(item => item.path === path);
    assert.equal(record?.sourceSpecSha256, hash, path);
    assert.deepEqual(record?.caseInventory, { active, skipped }, path);
  }
  /** @type {[string, string, string, number, number][]} */
  const toolkitCases = [
    ['case-flag-summary-list.component.spec.ts', '1323f52f', 'toolkit-case-flag-summary-presentation', 40, 0],
    ['update-flag-add-translation-form.component.spec.ts', '1323f52f', 'toolkit-case-flag-current-translation-form', 10, 0],
    ['datetime-picker-component.spec.ts', 'aa05ad37', 'toolkit-datetime-picker-rendered-parity', 19, 2],
    ['label-field.component.spec.ts', '1323f52f', 'toolkit-label-field-rendering-parity', 3, 0],
    ['/shared/utils.spec.ts', '1323f52f', 'toolkit-current-shared-utils', 29, 0]
  ];
  const currentToolkit = toolkit.sourceOverlays.find(overlay => overlay.revision === 'b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc');
  for (const [suffix, earlierRevision, groupId, active, skipped] of toolkitCases) {
    const current = currentToolkit?.testFiles.find(row => row.path.endsWith(suffix));
    const earlier = toolkit.sourceOverlays.find(overlay => overlay.revision.startsWith(earlierRevision))
      ?.testFiles.find(row => row.path === current?.path);
    const group = ledger.groups.find(row => row.id === groupId);
    const mapped = group?.legacy.find(row => row.path === current?.path && row.sourceSpecSha256 === current?.sourceSpecSha256);

    assert.deepEqual([earlier?.disposition, current?.disposition], ['mapped', 'mapped'], suffix);
    assert.equal(earlier?.sourceSpecSha256, current?.sourceSpecSha256, suffix);
    assert.deepEqual(current?.caseInventory, { active, skipped }, suffix);
    assert.deepEqual(earlier?.caseInventory, current.caseInventory, suffix);
    assert.equal(mapped?.caseMappings.length, active + skipped, suffix);
    assert.equal(mapped.caseMappings.filter(row => row.status === 'skipped').length, skipped, suffix);
    assert.equal(group.consumerAcceptance, 'pending', suffix);
  }

  const inventories = Object.values(ledger.sources).flatMap(source => [
    ...source.testFiles,
    ...(source.sourceOverlays ?? []).flatMap(overlay => overlay.testFiles)
  ]);
  const references = ledger.groups.flatMap(group => group.legacy);
  for (const record of [...inventories, ...references]) {
    for (const field of ['sourceSpecSha256', 'sourceFileSha256']) {
      if (Object.hasOwn(record, field)) {
        assert.match(record[field], /^[a-f0-9]{64}$/, record.path + ' ' + field);
      }
    }
  }
});

test('the pinned CommonLib and Toolkit test-file inventories expose unmapped and supporting files', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const expected = {
    common: { count: 118, sha256: '9c59237e5db3ff5c249554794651dd8e8d871c9021146c07a92b274b83a2a53f' },
    toolkit: { count: 348, sha256: '1b1f27a82fdea31a42b2f1d3d847c188d7efaed320bc2fa0712e6dda24a2e075' },
  };

  assert.equal(hasPartialFileMappingEvidence({ caseInventory: { active: 3 } }, []), false,
    'a partial source file with no scenario mappings must not pass from its inventory count alone');
  assert.equal(hasPartialFileMappingEvidence({ caseInventory: { active: 3 } }, [
    { sourceScenario: 'one recorded source case', status: 'mapped' }
  ]), true, 'one valid case mapping may coexist with unlisted active source cases');
  assert.equal(hasPartialFileMappingEvidence({ caseInventory: { active: 1 } }, [
    { sourceScenario: 'one recorded source case with a remaining branch', status: 'partial-subscenario' }
  ]), true, 'a partial subscenario is direct evidence of incomplete file coverage');
  assert.equal(hasPartialFileMappingEvidence({ caseInventory: { active: 3 } }, [
    { sourceScenario: 'unknown disposition', status: 'unknown' }
  ]), false, 'an unknown disposition is not valid partial-file evidence');

  for (const [family, contract] of Object.entries(expected)) {
    const records = ledger.sources[family].testFiles;
    assert.ok(Array.isArray(records), `${family} source inventory must be recorded`);
    const paths = records.map(record => record.path).sort();
    assert.equal(paths.length, contract.count, `${family} source file count`);
    assert.equal(new Set(paths).size, paths.length, `${family} inventory paths must be unique`);
    assert.equal(createHash('sha256').update(paths.join('\n')).digest('hex'), contract.sha256, `${family} inventory must match the pinned source tree`);

    const groups = ledger.groups.filter(group => group.family === family);
    const sourceOverlays = ledger.sources[family].sourceOverlays?.flatMap(overlay => overlay.testFiles) ?? [];
    const recordsByPath = new Map([...records, ...sourceOverlays].map(record => [record.path, record]));
    const references = groups.flatMap(group => group.legacy);
    for (const record of records) {
      const samePath = references.filter(legacy => legacy.path === record.path);
      if (record.disposition === 'mapped') assert.ok(samePath.length > 0, `${family}/${record.path}: missing behavior group`);
      else if (record.disposition === 'unassessed') {
        assert.ok(record.rationale?.trim(), `${family}/${record.path}: explain why it remains unassessed`);
        const baselineReferences = samePath.filter(legacy => {
          const differentSource = record.sourceSpecSha256 && legacy.sourceSpecSha256
            && record.sourceSpecSha256 !== legacy.sourceSpecSha256;
          return !differentSource || !sourceOverlays.some(overlay => overlay.path === record.path
            && overlay.sourceSpecSha256 === legacy.sourceSpecSha256);
        });
        assert.equal(baselineReferences.length, 0, `${family}/${record.path}: mapped file cannot be marked unassessed`);
      } else if (record.disposition === 'partial') {
        const partialMappings = samePath.flatMap(legacy => legacy.caseMappings ?? []);
        assert.ok(record.rationale?.trim(), `${family}/${record.path}: explain partial coverage`);
        assert.ok(hasPartialFileMappingEvidence(record, partialMappings),
          `${family}/${record.path}: partial file needs an explicitly partial scenario, mapped and unmapped scenarios, or unlisted active source scenarios`);
      } else if (record.disposition === 'owner-gated-divergence') {
        const gatedMappings = samePath.flatMap(legacy => legacy.caseMappings ?? [])
          .filter(item => item.status === 'owner-gated-divergence');
        assert.equal(family, 'toolkit', `${family}/${record.path}: only Toolkit files may be owner-gated here`);
        assert.ok(record.rationale?.trim(), `${family}/${record.path}: explain the owner gate`);
        assert.equal(gatedMappings.length, record.caseInventory?.active,
          `${family}/${record.path}: every active source case must be explicitly owner-gated`);
        assert.ok(gatedMappings.every(item => item.coreIds?.length === 0),
          `${family}/${record.path}: owner-gated source cases cannot claim Core mappings`);
      } else if (record.disposition === 'supporting') {
        assert.ok(['common', 'toolkit'].includes(family), `${family}/${record.path}: supporting inventory family is not reviewed`);
        assert.ok(record.rationale?.trim(), `${family}/${record.path}: explain why it is supporting evidence`);
        assert.equal(samePath.length, 0, `${family}/${record.path}: supporting file cannot be mapped as package behavior`);
      } else {
        assert.fail(`${family}/${record.path}: unsupported inventory disposition ${record.disposition}`);
      }
    }
    for (const group of groups) {
      for (const legacy of group.legacy) {
        const isExplicitRuntimeSource = Boolean(legacy.sourceFileSha256);
        assert.ok(recordsByPath.has(legacy.path) || isExplicitRuntimeSource,
          `${family}/${legacy.path}: missing from pinned inventory or explicit runtime-source hash`);
      }
    }
  }

  const identity = ledger.groups.find(group => group.id === 'toolkit-public-caselink-writer-formats');
  for (const [file, active, mapped] of [
    ['identity-writer.positive.spec.ts', 6, 6],
    ['identity-writer.negative.spec.ts', 8, 8],
  ]) {
    const path = `playwright_tests/tests/${file}`;
    const record = ledger.sources.toolkit.testFiles.find(item => item.path === path);
    const source = identity?.legacy.find(item => item.path === path);
    assert.deepEqual(record?.caseInventory, { active, skipped: 0 }, path);
    assert.equal(record?.disposition, active === mapped ? 'mapped' : 'partial', path);
    assert.equal(source?.caseMappings.length, active, path);
    assert.equal(source.caseMappings.filter(item => item.status === 'mapped').length, mapped, path);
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

test('Toolkit Workbasket Reset maps the current saved-route-state source case', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const overlay = ledger.sources.toolkit.sourceOverlays.find(
    item => item.revision === '1323f52f622aa8ca2f3af9adef120edf8124d089'
  );
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/workbasket-filters/workbasket-filters.component.spec.ts';
  const record = overlay?.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'toolkit-workbasket-reset-clears-route-state');
  const source = group?.legacy.find(item => item.path === path);
  const id = 'selective Workbasket Filters entry resets the state filter to Any when the URL still supplies a case state';
  assert.equal(record?.sourceSpecSha256, '6a4572ece88ce3de22472fc1dc4f1a0d6b135accabdd88eea3b62e7974f5b424');
  assert.deepEqual(record?.caseInventory, { active: 51, skipped: 0 });
  assert.equal(record?.disposition, 'partial');
  assert.equal(source?.sourceSpecSha256, record.sourceSpecSha256);
  assert.deepEqual(source?.caseMappings.map(item => [item.sourceScenario, item.coreIds, item.status]),
    [['should reset the state filter to Any when the current route has a saved state', [id], 'mapped']]);
  assert.ok(group?.core.some(item => item.lane === 'editorUnit' && item.id === id));
  assert.ok(inventory.editorUnit.required.includes(id));
});

test('Toolkit SearchResult maps multi-state paging at the reviewed source revision', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const overlay = ledger.sources.toolkit.sourceOverlays.find(
    item => item.revision === '1323f52f622aa8ca2f3af9adef120edf8124d089'
  );
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/search-result/search-result.component.spec.ts';
  const record = overlay?.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'toolkit-search-result-multi-state-pagination');
  const source = group?.legacy.find(item => item.path === path);
  const sourceCase = 'should preserve all selected case states when changing page';
  const mappedId = 'Search result pagination summary preserves selected case states when paging and treats an empty selection as unfiltered';
  const additiveId = 'Search result pagination summary preserves legacy scalar query values and skips unusable array entries';
  assert.equal(record?.sourceSpecSha256, '287b41f0dc8f45d5e9b957f413031fb4198b09c46b032a05ee3c9b54dbc5343c');
  assert.deepEqual(record?.caseInventory, { active: 49, skipped: 0 });
  assert.equal(record?.disposition, 'partial');
  assert.equal(source?.sourceSpecSha256, record.sourceSpecSha256);
  assert.deepEqual(source?.caseMappings.map(item => [item.sourceScenario, item.coreIds, item.status]),
    [[sourceCase, [mappedId], 'mapped']]);
  const feature = mapping.features.find(item => item.feature === 'Toolkit search results and field rendering');
  for (const id of [mappedId, additiveId]) {
    assert.ok(group.core.some(item => item.lane === 'editorUnit' && item.id === id), id);
    assert.ok(inventory.editorUnit.required.includes(id), id);
    assert.ok(feature?.contracts.editorUnit.includes(id), id);
  }

  const sharingGroup = ledger.groups.find(item => item.id === 'toolkit-search-result-sharing-selection');
  const sharingSource = sharingGroup?.legacy.find(item => item.path === path);
  const sharingId = 'Search result component contracts changes a single shareable row by case ID and clears the remaining selection on reset';
  assert.equal(sharingSource?.sourceSpecSha256, record?.sourceSpecSha256);
  assert.deepEqual(sharingSource?.caseInventory, record?.caseInventory);
  assert.deepEqual(sharingSource?.caseMappings.map(item => item.sourceLine), [464, 469, 489, 519, 538, 675, 698]);
  assert.deepEqual(sharingSource?.scenarios, sharingSource?.caseMappings.map(item => item.sourceScenario));
  assert.ok(sharingSource?.caseMappings.every(item => item.status === 'mapped' && item.coreIds.length === 1 && item.coreIds[0] === sharingId));
  assert.deepEqual(sharingGroup?.core, [{ lane: 'editorUnit', id: sharingId }]);
  assert.ok(inventory.editorUnit.required.includes(sharingId));
  assert.ok(feature?.contracts.editorUnit.includes(sharingId));
});

test('Toolkit fixed and dynamic multiselect writer cases retain exact source and Editor links', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const requiredSpecs = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const toolkit = ledger.sources.toolkit;
  const revision = '1323f52f622aa8ca2f3af9adef120edf8124d089';
  const current = toolkit.sourceOverlays.find(overlay => overlay.revision === revision);
  const palette = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/';
  const expected = [
    {
      groupId: 'toolkit-dynamic-choice-write-parity',
      path: palette + 'dynamic-multi-select-list/write-dynamic-multi-select-list-field.component.spec.ts',
      historic: '240c7d3ed85288b51f1f2fca7094747ae72addd58f5f8bd34161767ec9b84298',
      digest: '1c6658581416153f3f56e1795ae2ede42b1f33faf34dcd4049c0a550b4b56565',
      status: 'mapped',
      lines: [130, 134, 140, 150, 193, 199, 231, 237],
    },
    {
      groupId: 'toolkit-multi-select-list-writer-parity',
      path: palette + 'multi-select-list/write-multi-select-list-field.component.spec.ts',
      historic: '3587b748939e05b6e3bbc6ba3fcd98cdebb4198ce81cb2e209f8e5155af9e294',
      digest: '861c6def1791b065ffd68f7660d54fa93092e57d95d82ebff6da44ac57395487',
      status: 'mapped',
      lines: [79, 83, 89, 99, 109, 120],
    },
  ];
  for (const entry of expected) {
    const counts = { active: entry.lines.length, skipped: 0 };
    const prior = toolkit.testFiles.find(item => item.path === entry.path);
    const now = current?.testFiles.find(item => item.path === entry.path);
    const group = ledger.groups.find(item => item.id === entry.groupId);
    const spec = group?.legacy.find(item => item.path === entry.path);
    assert.deepEqual([prior?.sourceSpecSha256, prior?.caseInventory], [entry.historic, counts], entry.path);
    assert.equal(prior.disposition, entry.status, entry.path);
    assert.deepEqual([now?.disposition, now?.sourceSpecSha256, now?.caseInventory],
      [entry.status, entry.digest, counts], entry.path);
    assert.deepEqual([spec?.sourceSpecSha256, spec?.caseInventory, spec?.skippedScenarios],
      [entry.digest, counts, []], entry.path);
    assert.ok(spec?.runner.endsWith(revision));
    assert.deepEqual(spec?.caseMappings.map(item => item.sourceLine), entry.lines);
    assert.deepEqual(spec.caseMappings.map(item => item.sourceScenario), spec.scenarios);
    assert.deepEqual(spec.caseMappings.map(item => item.status),
      entry.lines.map((_, index) => index === 0 ? entry.status : 'mapped'));
    assert.ok(group.evidence.some(item => item.endsWith('/' + toolkit.revision + '/' + entry.path)));
    assert.ok(group.evidence.some(item => item.endsWith('/' + revision + '/' + entry.path)));
    for (const item of spec.caseMappings) {
      assert.ok(item.coreIds.length > 0, item.sourceScenario);
      for (const id of item.coreIds) {
        assert.ok(group.core.some(contract => contract.lane === 'editorUnit' && contract.id === id), id);
        assert.ok(requiredSpecs.includes(id) && inventory.editorUnit.required.includes(id), id);
      }
    }
    assert.equal(group.owner.acceptance, 'pending');
    assert.equal(group.consumerAcceptance, 'pending');
    if (entry.groupId === 'toolkit-dynamic-choice-write-parity') {
      const added = spec.caseMappings.filter(item => item.sourceScenario === 'should add value to checkbox when selected');
      assert.deepEqual(added.map(item => [item.sourceLine, item.sourceContext, item.coreIds]), [
        [199, 'Null Value Dynamic Case Field',
          ['Dynamic writer real control contracts normalizes a null multiselect value to no selection and supports choosing an option']],
        [237, 'Object Value Dynamic Case Field',
          ['Dynamic writer real control contracts normalizes a non-array object multiselect value to no selection and supports choosing an option']],
      ]);
    }
  }
});

test('Toolkit case-list specs retain pinned source hashes and exact mapped case counts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const expected = [
    ['toolkit-case-list-selection-rendering', 'projects/ccd-case-ui-toolkit/src/lib/shared/components/case-list/case-list.component.spec.ts', 18, '782a9c655e79fbde63922e91b22bf511904768d859aea088958f723a0f073713'],
    ['toolkit-case-list-filters-wrapper', 'projects/ccd-case-ui-toolkit/src/lib/shared/components/case-list-filters/case-list-filters.component.spec.ts', 4, 'a7419b8fbabefbdf94ce4edc1ab54c38aeb8a98f0c35076ba756ac4c8ca15ae8'],
  ];

  const current = ledger.sources.toolkit.sourceOverlays.find(
    item => item.revision === '1323f52f622aa8ca2f3af9adef120edf8124d089'
  );
  for (const [id, path, active, sourceSpecSha256] of expected) {
    const records = id === 'toolkit-case-list-filters-wrapper' ? current?.testFiles : ledger.sources.toolkit.testFiles;
    const record = records?.find(item => item.path === path);
    const group = ledger.groups.find(item => item.id === id);
    assert.equal(record?.disposition, 'mapped', `${path}: disposition`);
    assert.equal(record?.sourceSpecSha256, sourceSpecSha256, `${path}: source hash`);
    assert.deepEqual(record?.caseInventory, { active, skipped: 0 }, `${path}: case inventory`);
    assert.equal(group?.legacy[0]?.path, path);
    assert.equal(group?.legacy[0]?.sourceSpecSha256, sourceSpecSha256);
    assert.deepEqual(group?.legacy[0]?.caseInventory, { active, skipped: 0 });
    assert.equal(group?.legacy[0]?.caseMappings.length, active);
    assert.ok(group?.core.length, `${id}: linked Core contracts`);
    assert.ok(group?.gaps.length, `${id}: residual migration gaps remain explicit`);
  }
  const validationId = 'Case list filters compatibility contract forwards date-range errors through the rendered wrapper and clears them before a valid Apply';
  const publicMethodId = 'Case list filters compatibility contract forwards wrapper validation errors unchanged through its public method';
  const wrapper = ledger.groups.find(item => item.id === 'toolkit-case-list-filters-wrapper');
  const validationCase = wrapper?.legacy[0]?.caseMappings.find(item => item.sourceScenario === 'should pass on WorkbasketFilters validation errors');
  assert.equal(validationCase?.status, 'mapped');
  assert.deepEqual(validationCase?.coreIds, [validationId]);
  assert.ok(inventory.editorUnit.required.includes(validationId));
  assert.ok(wrapper?.core.some(item => item.lane === 'editorUnit' && item.id === validationId));
  assert.ok(inventory.editorUnit.required.includes(publicMethodId));
  assert.ok(wrapper?.core.some(item => item.lane === 'editorUnit' && item.id === publicMethodId));
});

test('Toolkit CaseList eight-column rendering source cases map to required Core browser evidence', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const sourcePath = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/case-list/case-list.component.spec.ts';
  const sourceHash = '782a9c655e79fbde63922e91b22bf511904768d859aea088958f723a0f073713';
  const title = 'case list renders the pinned eight-column Toolkit fixture with first-column selection';
  const dateTitle = 'case list renders Toolkit en-GB dates and null fallbacks';
  const sourceScenarios = [
    'should render a table <thead> and <tbody>',
    'should render columns based on TableConfig',
    'should render one row for each Case',
    'should render required columns for each Case row, with a checkbox in the first column',
    'should select a Case',
    'should unselect a Case',
    'should render a table <thead> and <tbody> without selection',
    'should render columns based on TableConfig without selection',
    'should not render a "select all" checkbox element',
    'should not render a checkbox selection element for a data row'
  ];
  const group = ledger.groups.find(item => item.id === 'toolkit-case-list-selection-rendering');
  const source = group?.legacy.find(item => item.path === sourcePath);
  assert.equal(source?.sourceSpecSha256, sourceHash);
  for (const scenario of sourceScenarios) {
    const item = source?.caseMappings.find(mappingCase => mappingCase.sourceScenario === scenario);
    assert.equal(item?.status, 'mapped', `eight-column browser contract closes ${scenario}`);
    const expectedCoreIds = scenario === 'should render required columns for each Case row, with a checkbox in the first column'
      ? [title, 'case list renders configured columns and selects a case once with the keyboard', dateTitle]
      : [title];
    assert.deepEqual(item?.coreIds, expectedCoreIds);
  }
  assert.ok(group?.core.some(item => item.lane === 'browser' && typeof item.id === 'object' && item.id.title === title));
  assert.ok(group?.core.some(item => item.lane === 'browser' && typeof item.id === 'object' && item.id.title === dateTitle));
  assert.ok(inventory.browser.required.some(item => item.projectName === 'chromium' && item.title === title && item.feature === 'case-list'));
  const feature = mapping.features.find(item => item.feature === 'Case list and numbered pagination');
  assert.ok(feature?.contracts.browser.some(item => item.title === title && item.feature === 'case-list'));
});

test('Toolkit CCD pagination maps all 24 pinned source cases to required Core browser evidence', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const sourcePath = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/pagination/pagination.component.spec.ts';
  const sourceHash = '07c6cbbf62652507355ff403df7a55d403426469b42d589862fa2f7488785e4a';
  const expectedTitles = [
    'CCD pagination mirrors Toolkit page windows, locale formatting and ellipsis classes',
    'CCD pagination tracks growing results and externally changed current pages',
    'CCD pagination works before PaginatePipe and keeps multiple instances independent',
    'CCD pagination preserves Toolkit boolean defaults, literal attributes and auto-hide state',
    'CCD pagination places custom labels and screen-reader names in Toolkit locations',
  ];
  const sourceScenarios = [
    'should display the correct page links (simple)',
    'should display the correct page links (formatted numbers over 1000) with comma',
    'should display the correct page links (formatted numbers over 1000) with dot',
    'should display the correct page links (end ellipsis)',
    'should display the correct page links (start ellipsis)',
    'should display the correct page links (double ellipsis)',
    'should add "ellipsis" class to ellipsis links',
    'should update links when collection size changes',
    'should update the currently-active page when currentPage changes',
    'should highlight the currently-active page when currentPage is passed as a numeric string',
    'should allow the pagination-controls to come before the PaginatePipe',
    'should allow multiple independent instances (controller test)',
    'should allow multiple independent instances (template test)',
    '"autoHide" should be boolean',
    '"autoHide" should work with non-data-bound values',
    '"autoHide" state should be reflected in default template',
    '"directionLinks" should be boolean',
    '"directionLinks" should work with non-data-bound values',
    '"responsive" should work with non-data-bound values',
    'previousLabel should bind in correct locations',
    'nextLabel should bind in correct locations',
    'screenReaderPaginationLabel should bind in correct locations',
    'screenReaderPageLabel should bind in correct locations',
    'screenReaderCurrentLabel should bind in correct locations',
  ];
  const source = ledger.sources.toolkit.testFiles.find(item => item.path === sourcePath);
  const group = ledger.groups.find(item => item.id === 'toolkit-ccd-pagination-parity');
  assert.equal(source?.disposition, 'mapped');
  assert.equal(source?.sourceSpecSha256, sourceHash);
  assert.deepEqual(source?.caseInventory, { active: 24, skipped: 0 });
  assert.deepEqual(source?.scenarios, sourceScenarios);
  assert.equal(group?.legacy[0]?.path, sourcePath);
  assert.deepEqual(group?.legacy[0]?.caseInventory, { active: 24, skipped: 0 });
  const caseMappings = group?.legacy[0]?.caseMappings ?? [];
  assert.deepEqual(caseMappings.map(item => item.sourceScenario), sourceScenarios);
  assert.ok(caseMappings.every(item => item.status === 'mapped' && item.coreIds.length === 1));
  assert.deepEqual(group?.core.map(item => item.id.title), expectedTitles);
  assert.ok(group?.core.every(item => item.lane === 'browser' && inventory.browser.required.some(required =>
    required.projectName === item.id.projectName && required.title === item.id.title && required.file === item.id.file
  )));
  const feature = mapping.features.find(item => item.feature === 'Pagination controls');
  assert.ok(expectedTitles.every(title => feature?.contracts.browser.some(item => item.title === title && item.feature === 'pagination')));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('Toolkit case-flag writer inventory records its partial scenario cross-reference without claiming one-to-one parity', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const sourcePath = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/case-flag/write-case-flag-field.component.spec.ts';
  const record = ledger.sources.toolkit.testFiles.find(item => item.path === sourcePath);
  const group = ledger.groups.find(item => item.id === 'toolkit-case-flag-writer-unit-parity');
  assert.equal(record?.disposition, 'partial');
  assert.equal(group?.legacy[0]?.path, sourcePath);
  assert.deepEqual(group?.legacy[0]?.caseInventory, { active: 66, skipped: 1 });
  assert.equal(group?.core.length, 74);
  assert.ok(group?.gaps.some(gap => /Case-by-case assertion parity .* remains open/.test(gap)));
  assert.ok(group?.core.every(contract => inventory.editorUnit.required.includes(contract.id)));
});

test('Toolkit current FlagWriter source scenarios reuse the six rendered Core contracts without claiming leaf or host parity', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const revision = 'b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc';
  const group = ledger.groups.find(item => item.id === 'toolkit-flag-writer-rendered-workflows');
  const expected = [
    {
      path: 'playwright_tests/tests/flag-writer.positive.spec.ts',
      hash: '1abb337e45302b066e8d4f07150025fffc170a59e07166cd38754a7638b3d9b5',
      caseInventory: { active: 2, skipped: 0 },
      mappings: [
        ['selects a flag type and emits a valid selection event', 'mapped', 'selects Step-free access and moves the flag writer to comments'],
        ['updates a requested flag to active with an explanation', 'partial', 'writes the activation reason to the case flag while retaining the original comment']
      ]
    },
    {
      path: 'playwright_tests/tests/flag-writer.negative.spec.ts',
      hash: '43ae9b6e69c4645e5a8ee23c05b9717f20378ba08828144a8308dc8ff6a8ddd6',
      caseInventory: { active: 4, skipped: 0 },
      mappings: [
        ['requires a flag type and clears the error after a selection', 'mapped', 'requires a flag type and clears the rendered warning after a valid selection'],
        ['reports unavailable flag reference data and prevents selection progression', 'partial', 'renders unavailable flag reference data with no flag type choices'],
        ['requires a reason before rejecting a requested flag', 'mapped', 'requires a reason to reject a requested flag and clears the reason error after correction'],
        ['external users cannot choose an internal flag or arbitrary update status', 'mapped', 'restricts external flag choices and records the required reason for making support inactive']
      ]
    }
  ];
  const expectedCoreTitles = expected.flatMap(item => item.mappings.map(([, , coreId]) => coreId));

  assert.equal(ledger.sources.toolkit.upstreamSnapshot.currentMaster, 'befe384f55ac08123c3f81fe30cbdabc784fe0f0');
  for (const source of expected) {
    const record = ledger.sources.toolkit.sourceOverlays
      .find(item => item.revision === revision)?.testFiles.find(item => item.path === source.path);
    const evidence = group?.legacy.find(item => item.path === source.path);
    assert.deepEqual([record?.disposition, record?.sourceSpecSha256, record?.caseInventory],
      ['partial', source.hash, source.caseInventory]);
    assert.deepEqual([evidence?.runner, evidence?.sourceSpecSha256, evidence?.caseInventory],
      [`Toolkit Playwright at current source revision ${revision}`, source.hash, source.caseInventory]);
    assert.deepEqual(evidence?.caseMappings.map(item => [item.sourceScenario, item.status, item.coreId]), source.mappings);
  }
  assert.deepEqual(group?.core.map(item => item.id.title).sort(), expectedCoreTitles.sort());
  assert.ok(group?.core.every(contract => inventory.editorDrivers.required.some(required =>
    required.projectName === contract.id.projectName && required.title === contract.id.title && required.file === contract.id.file
  )));
  assert.ok(group?.gaps.some(gap => /Toolkit leaf|host progression/.test(gap)));
});

test('Toolkit current case-flag writer maps the collection update and internal Welsh status-reason saves', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const required = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const revision = 'b9ef152b2ea618b1ece97030fb6a00793c3bb931';
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/case-flag/write-case-flag-field.component.spec.ts';
  const hash = 'e0197ce5c11b8ee7fb5dcdf7c284a7fc851fa00195244df805dea6f6f4f6cd05';
  const overlay = ledger.sources.toolkit.sourceOverlays.find(item => item.revision === revision);
  const group = ledger.groups.find(item => item.id === 'toolkit-case-flag-current-welsh-status-reason');
  const source = group?.legacy.find(item => item.path === path);
  const records = overlay?.testFiles.filter(item => item.path === path);
  const writer = 'Case flag writer collection contracts ';
  /** @type {Array<[string, number, 'mapped' | 'partial' | 'owner-gated-divergence', ...string[]]>} */
  const expected = [
    ['should update flag in collection when updating a case flag', 753, 'mapped',
      writer + 'persists both status reasons from the translation form',
      writer + 'updates the selected Other flag and restores untouched details across both collections'],
    ['should set only flagUpdateComment_cy when language is Welsh and only one update is made', 813, 'mapped',
      writer + 'persists a Welsh-only status reason from the update form without replacing English'],
    ['should set flagUpdateComment_cy to null when Welsh reason is blank and language is not Welsh', 847, 'mapped',
      writer + 'stores a blank Welsh status reason as null when the translation form explicitly clears it'],
    ['should set only flagComment_cy when language is Welsh and only one update is made', 830, 'mapped',
      writer + 'updates Welsh comments in the chosen nested flag and restores a previous draft edit']
  ];
  const coreOnly = [
    writer + 'never populates the external Welsh status reason with saved internal text',
    writer + 'keeps the default status reason control for legacy internal updates in Welsh',
    writer + 'leaves an absent Welsh status reason absent when the empty input is untouched',
    writer + 'clears the Welsh status reason on explicit deselection while preserving English',
    writer + 'keeps the English reason accepted after correcting Welsh on Next and reopening the shared review form',
    writer + 'restores saved status reasons on selecting another collection and keeps drafts only for the same flag',
    'Case flag translation form renders and validates both status reason translation inputs',
    'Flag update dynamic display text switches status reason languages in the open form and validates both ordinary drafts on Next'
  ];
  const inventoryCounts = { active: 69, skipped: 1 };
  const baseline = ledger.sources.toolkit.testFiles.find(item => item.path === path);
  const current = ledger.sources.toolkit.sourceOverlays
    .find(item => item.revision === 'b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc')?.testFiles.find(item => item.path === path);
  assert.deepEqual([current?.disposition, current?.sourceSpecSha256, current?.caseInventory],
    ['partial', hash, inventoryCounts]);
  assert.deepEqual([baseline?.disposition, baseline?.sourceSpecSha256, baseline?.caseInventory],
    ['partial', '07fce3efc82306e5e303c173423ba946330b6a76048a202110218405053504e3', { active: 66, skipped: 1 }]);
  assert.deepEqual(records?.map(item => [item.disposition, item.sourceSpecSha256, item.caseInventory]),
    [['partial', hash, inventoryCounts]]);
  assert.deepEqual([source?.sourceSpecSha256, source?.caseInventory], [hash, inventoryCounts]);
  assert.deepEqual(source.scenarios, expected.map(([title]) => title));
  assert.deepEqual(source.skippedScenarios, [
    'should move the Case Flag field to the next state, and update the validity if it is at the final state (FLAG_SUMMARY)'
  ]);
  assert.deepEqual(source.caseMappings.map(item => [item.sourceScenario, item.sourceLine, item.status, ...item.coreIds]), expected);
  const mappedCoreIds = [...new Set(expected.flatMap(([, , , ...ids]) => ids))].sort();
  assert.deepEqual(group.core.map(({ id }) => id).sort(), mappedCoreIds);
  assert.equal(group.owner.acceptance, 'pending');
  assert.equal(group.consumerAcceptance, 'pending');

  const feature = mapping.features.find(item => item.feature === 'Case editor: flags and language');
  for (const id of [...expected.flatMap(([, , , ...ids]) => ids), ...coreOnly]) {
    assert.ok(inventory.editorUnit.required.includes(id), id);
    assert.ok(required.includes(id), id);
    assert.ok(feature?.contracts.editorUnit.includes(id), id);
  }
});

test('Toolkit current UpdateFlag source cases map to rendered Core contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/case-flag/components/update-flag/update-flag.component.spec.ts';
  const hash = '188dd8339c93751435fefffe56623f41758d2f26b3eaa28172c08f63b4cbd8f3';
  const source = ledger.groups.find(item => item.id === 'toolkit-case-flag-update')?.legacy.find(item => item.path === path);
  const currentRecord = ledger.sources.toolkit.sourceOverlays
    .find(item => item.revision === 'b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc')?.testFiles.find(item => item.path === path);
  const coreId = 'Case flag update contracts removes stale Welsh translation fields when translation is no longer requested';
  const v21Id = 'UpdateFlag rendered parity shows V2.1 controls and hides V1 controls for internal users';
  const v1Id = 'UpdateFlag rendered parity shows V1 controls and hides V2.1 controls for internal users';
  const makeInactiveId = 'UpdateFlag rendered parity updates the V1 flag comment and status through Make inactive';
  const externalId = 'UpdateFlag rendered parity shows only the status reason field for external Manage Support';
  const navigationId = 'UpdateFlag rendered parity calls the child journey after valid update and blocks it when validation reports an error';
  const requestedRadiosId = 'UpdateFlag rendered parity renders every supported status radio for a Requested flag';
  const activeRadiosId = 'UpdateFlag rendered parity renders only Active and Inactive status radios for an Active flag';
  const inactiveRadiosId = 'UpdateFlag rendered parity renders no status radios for terminal status Inactive';
  const notApprovedRadiosId = 'UpdateFlag rendered parity renders no status radios for terminal status Not approved';
  const originalStatusId = 'UpdateFlag rendered parity uses the persisted original status when rendering available progressions';
  const warningVisibilityId = 'UpdateFlag rendered parity shows the V2.1 warning for an externally visible flag and hides it for an internal flag';
  const updateWarningId = 'UpdateFlag rendered parity hides the V2.1 warning for the legacy Update context';
  const externalWarningId = 'UpdateFlag rendered parity hides the V2.1 warning for the external UpdateExternal context';
  const englishCommentsId = 'UpdateFlag rendered parity populates comments from English when English is the default language';
  const welshOnlyCommentsId = 'UpdateFlag rendered parity populates comments from Welsh when only Welsh comments are available';
  const welshCommentsId = 'UpdateFlag rendered parity populates comments from Welsh when Welsh is selected';
  const englishFallbackCommentsId = 'UpdateFlag rendered parity falls back to English comments when Welsh is selected without Welsh comments';
  const englishCommentRequiredId = 'UpdateFlag rendered parity shows the required comment error after a saved English comment is deleted';
  const welshCommentRequiredId = 'UpdateFlag rendered parity shows the required comment error after the sole saved Welsh comment is deleted';
  const externalReasonRequiredId = 'UpdateFlag rendered parity records external required-reason validation and emits the invalid flag update';
  const externalReasonAcceptedId = 'UpdateFlag rendered parity accepts a 200-character external reason and sets the flag Inactive with the full reason';

  assert.equal(ledger.sources.toolkit.upstreamSnapshot.currentMaster, 'befe384f55ac08123c3f81fe30cbdabc784fe0f0');
  assert.deepEqual([currentRecord?.disposition, currentRecord?.sourceSpecSha256, currentRecord?.caseInventory],
    ['partial', hash, { active: 41, skipped: 0 }]);
  assert.deepEqual([source?.disposition, source?.sourceSpecSha256, source?.caseInventory],
    ['partial', hash, { active: 41, skipped: 0 }]);
  assert.deepEqual(source?.caseMappings.map(item => [item.sourceScenario, item.sourceLine, item.status, ...item.coreIds]), [
    ['should populate the flag comments textarea from English comments field when selected language is English (default)', 181, 'mapped', englishCommentsId],
    ['should populate the flag comments textarea from Welsh comments field when only Welsh comments are available', 189, 'mapped', welshOnlyCommentsId],
    ['should populate the flag comments textarea from Welsh comments field when selected language is Welsh', 198, 'mapped', welshCommentsId],
    ['should populate from English comments field when the selected language is Welsh but there are no Welsh comments', 208, 'mapped', englishFallbackCommentsId],
    ['should show an error message on clicking "Next" if existing comments have been deleted', 236, 'mapped', englishCommentRequiredId],
    ['should show an error message on clicking "Next" if existing comments in Welsh have been deleted', 264, 'mapped', welshCommentRequiredId],
    ['should render flag status radio buttons correctly when current flag status is "Requested"', 336, 'mapped', requestedRadiosId],
    ['should render flag status radio buttons correctly when current flag status is "Active"', 352, 'mapped', activeRadiosId],
    ['should not render any flag status radio buttons when current flag status is "Inactive"', 366, 'partial', inactiveRadiosId],
    ['should not render any flag status radio buttons when current flag status is "Not approved"', 375, 'mapped', notApprovedRadiosId],
    ['should display only the status reason textarea for Manage Support', 555, 'mapped', externalId],
    ['should remove the Welsh status reason when translation is deselected', 568, 'mapped', coreId],
    ['should not display the warning text for case workers and internal staff users if Case Flags v2.1 is enabled and the selected flag is internally visible only', 584, 'mapped', warningVisibilityId],
    ['should display the warning text for case workers and internal staff users if Case Flags v2.1 is enabled and the selected flag is externally visible', 595, 'mapped', warningVisibilityId],
    ['should not display the warning text for case workers and internal staff users if Case Flags v2.1 is not enabled', 606, 'mapped', updateWarningId],
    ['should not display the warning text for solicitors and external users', 613, 'mapped', externalWarningId],
    ['should show correct error message for support request on clicking "Next" if no status reason has been entered', 636, 'partial', externalReasonRequiredId],
    ['should set the flag status to "Inactive" and update the status reason on clicking "Next" for an external user', 661, 'mapped', externalReasonAcceptedId],
    ['should show the v2.1 flag status section and translation checkbox if user is internal and Case Flags v2.1 is enabled', 687, 'mapped', v21Id],
    ['should not show the v2.1 flag status section and translation checkbox if user is internal and Case Flags v2.1 is not enabled', 696, 'mapped', v1Id],
    ['should not show the v2.1 flag status section and translation checkbox if user is external', 705, 'mapped', externalId],
    ['should not show the v1 flag status section if user is internal and Case Flags v2.1 is enabled', 714, 'mapped', v21Id],
    ['should show the v1 flag status section if user is internal and Case Flags v2.1 is not enabled', 721, 'mapped', v1Id],
    ['should not show the v1 flag status section if user is external', 728, 'mapped', externalId],
    ['should update the flag comments and status, for Case Flags v1', 735, 'mapped', makeInactiveId],
    ['should use the original persisted flag status instead of the UI value, to determine the actual flag status', 764, 'mapped', originalStatusId],
    ['should call onNext method when next is called', 783, 'mapped', navigationId],
    ['should call super next method when errorMessages length is 0', 789, 'mapped', navigationId],
    ['should not call super next method when errorMessages length is not 0', 798, 'mapped', navigationId]
  ]);
  assert.deepEqual([
    source.caseMappings.filter(item => item.status === 'mapped').length,
    source.caseMappings.filter(item => item.status === 'partial').length,
    source.caseInventory.active - source.caseMappings.length
  ], [27, 2, 12]);
  for (const id of [
    coreId, v21Id, v1Id, makeInactiveId, externalId, navigationId, requestedRadiosId, activeRadiosId, inactiveRadiosId,
    notApprovedRadiosId, originalStatusId, warningVisibilityId, updateWarningId, externalWarningId,
    englishCommentsId, welshOnlyCommentsId, welshCommentsId, englishFallbackCommentsId,
    englishCommentRequiredId, welshCommentRequiredId, externalReasonRequiredId, externalReasonAcceptedId
  ]) {
    assert.ok(inventory.editorUnit.required.includes(id), id);
  }
});


test('Toolkit current flag translation maps all six form fields and their length boundary', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const required = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'toolkit-case-flag-current-translation-form');
  const source = group?.legacy[0];
  const overlay = ledger.sources.toolkit.sourceOverlays.find(
    item => item.revision === 'b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc');
  const record = overlay?.testFiles.find(item => item.path === source?.path);
  const hash = '51c1e1b20d2ec7216774f559d9a1b328c43d6babfa410fdb31b575534554d6d9';
  const hides = 'Case flag translation form hides both Other description fields for a different flag or no selection';
  const advances = 'Case flag translation form lets comment translation advance with unused overlength Other descriptions';
  const restoreId = 'Case flag translation form restores the selected flag translations and balances the parent journey page';
  const allSix = 'Case flag translation form covers all six translation fields and the 200 character boundary';
  const renderedFour = 'Case flag translation form renders all four translation fields and their character-limit errors at 201 but not 200';
  const renderedStatus = 'Case flag translation form renders and validates both status reason translation inputs';

  assert.deepEqual([record?.disposition, record?.sourceSpecSha256, record?.caseInventory],
    ['mapped', hash, { active: 10, skipped: 0 }]);
  assert.equal(source?.sourceSpecSha256, hash);
  assert.deepEqual(source?.caseInventory, record?.caseInventory);
  assert.deepEqual(source?.scenarios, source?.caseMappings.map(item => item.sourceScenario));
  assert.deepEqual(source?.caseMappings.map(item => [item.sourceLine, item.status]), [
    [94, 'mapped'], [98, 'mapped'], [104, 'mapped'], [111, 'mapped'], [118, 'mapped'],
    [126, 'mapped'], [137, 'mapped'], [146, 'mapped'], [210, 'mapped'], [230, 'mapped']
  ]);
  assert.deepEqual(source?.caseMappings.find(item => item.sourceLine === 104)?.coreIds, [hides, advances]);
  assert.deepEqual(source?.caseMappings.find(item => item.sourceLine === 111)?.coreIds, [hides]);
  assert.deepEqual(source?.caseMappings.filter(item => [118, 126].includes(item.sourceLine)).map(item => item.coreIds), [[restoreId], [restoreId]]);
  assert.deepEqual(source?.caseMappings.filter(item => [137, 146, 210].includes(item.sourceLine)).map(item => item.coreIds), [
    [allSix], [allSix, renderedFour, renderedStatus], [allSix]
  ]);
  assert.ok([restoreId, allSix].every(id => group?.core.some(contract => contract.lane === 'editorUnit' && contract.id === id)));
  assert.ok([hides, advances, restoreId, allSix].every(id => inventory.editorUnit.required.includes(id)));
  assert.ok([hides, advances, restoreId, allSix].every(id => required.includes(id)));
  const feature = mapping.features.find(item => item.feature === 'Case editor: flags and language');
  assert.ok([hides, advances, restoreId, allSix].every(id => feature?.contracts.editorUnit.includes(id)));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('Toolkit case-flag workflow inventory pins eight source specs and accounts for all active and skipped cases', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'toolkit-case-flag-workflow-parity');
  /** @type {Array<[string, string, number, number]>} */
  const expected = [
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/case-flag/components/add-comments/add-comments.component.spec.ts', '9dc9d6a2777b44bfadb57ab06109139c228bab6d89b114fbb12af3d60e8305dc', 17, 0],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/case-flag/components/confirm-flag-status/confirm-flag-status.component.spec.ts', '6570e8e2d0f13c79be58c26e2bc74ec659e2f272f4686799377872e9e6a58bfa', 10, 0],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/case-flag/components/manage-case-flags/manage-case-flags.component.spec.ts', '7cacc8ad54ea6f4f669a46db3d9735789327837b553f340ecbb627aed3ee4a46', 19, 0],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/case-flag/components/search-language-interpreter/search-language-interpreter.component.spec.ts', 'be9f1590cec9c11130af07ca9f0fd87e66058f531c1058f7996bf9bfb8ac8da2', 23, 1],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/case-flag/components/select-flag-location/select-flag-location.component.spec.ts', '29704cf4e095687b0861f5cf58224b8483db65e3e4a30eb03c40bc0d7e5fc6e1', 9, 0],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/case-flag/components/select-flag-type/select-flag-type.component.spec.ts', '94acff45f75400affb40ebb2beb3b32bc6bcea8011ab65f4ca039b9665bdd7c8', 39, 2],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/case-flag/components/update-flag/update-flag-add-translation-form/update-flag-add-translation-form.component.spec.ts', '321f23d5e3061c246cfcefa47b84629ec22032ffd873876ffa21a620d340e64d', 7, 0],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/case-editor/services/case-flag-state.service.spec.ts', 'f17e74902ff0d227a6399e144f52df1db7eb20090633034c332695e4f1e5ef8a', 2, 0]
  ];
  for (const [path, hash, active, skipped] of expected) {
    const inventoryRecord = ledger.sources.toolkit.testFiles.find(item => item.path === path);
    const source = group?.legacy.find(item => item.path === path);
    assert.equal(inventoryRecord?.sourceSpecSha256, hash, `${path}`);
    assert.equal(inventoryRecord?.disposition, 'mapped', `${path}`);
    assert.deepEqual(inventoryRecord?.caseInventory, { active, skipped }, `${path}`);
    assert.equal(source?.sourceSpecSha256, hash, `${path}`);
    assert.deepEqual(source?.caseInventory, { active, skipped }, `${path}`);
    assert.equal(source?.scenarios.length, active, `${path}: active source cases named`);
    assert.equal(source?.caseMappings.length, active, `${path}: active source cases classified`);
    assert.deepEqual(source?.caseMappings.map(item => item.sourceScenario), source?.scenarios, `${path}: scenario mapping order`);
    assert.equal(source?.skippedScenarios.length, skipped, `${path}: skipped cases retained`);
  }
  assert.equal(expected.reduce((total, [, , active]) => total + active, 0), 126);
  assert.equal(expected.reduce((total, [, , , skipped]) => total + skipped, 0), 3);
  assert.equal(group?.legacy.flatMap(source => source.caseMappings).filter(mapping => mapping.status === 'gap').length, 0);
  assert.equal(group?.legacy.flatMap(source => source.caseMappings).filter(mapping => mapping.status === 'mapped').length, 109);
  assert.equal(group?.legacy.flatMap(source => source.caseMappings).filter(mapping => mapping.status === 'partial').length, 16);
  const noFlagsSource = group?.legacy.find(source => source.path.endsWith('/manage-case-flags/manage-case-flags.component.spec.ts'));
  assert.equal(noFlagsSource?.caseMappings.filter(mapping => mapping.status === 'gap').length, 0);
  assert.equal(noFlagsSource?.caseMappings.filter(mapping => mapping.status === 'partial').length, 4);
  assert.equal(noFlagsSource?.caseMappings.filter(mapping => mapping.status === 'mapped').length, 15);
  for (const [scenario, coreId] of [
    ['should map all parties and their flags to a single array for display purposes, excluding "Inactive" and "Not approved"', 'Case flag writer migration contract filters persisted inactive flags and reports when no selectable flags remain'],
    ['should map a flag instance for display, where the parent Flags object is a sub-field of a Complex type', 'Case flag writer migration contract resolves nested persisted flag details and retains a changed selected status'],
    ['should not cache any changes to the comments and description fields (English and Welsh) if the user starts over', 'Case flag writer migration contract restores persisted bilingual comments and descriptions for root flags when starting over'],
    ['should return the correct flag ID when all properties are present', 'Case flag writer migration contract returns an exact flag identity or an empty value when a part is missing']
  ]) {
    const mapping = noFlagsSource?.caseMappings.find(item => item.sourceScenario === scenario);
    assert.deepEqual(mapping && { status: mapping.status, coreIds: mapping.coreIds }, { status: 'mapped', coreIds: [coreId] });
    assert.ok(inventory.editorUnit.required.includes(coreId));
  }
  const noFlagsMapping = noFlagsSource?.caseMappings.find(mapping => mapping.sourceScenario === 'should set an error condition if the case has no flags');
  const noFlagsContinuation = 'Case flag writer migration contract blocks parent continuation when Manage Case Flags emits the no-flags error';
  assert.deepEqual(noFlagsMapping && { status: noFlagsMapping.status, coreIds: noFlagsMapping.coreIds }, {
    status: 'mapped',
    coreIds: [
      'Case flag writer migration contract filters persisted inactive flags and reports when no selectable flags remain',
      noFlagsContinuation
    ]
  });
  assert.ok(inventory.editorUnit.required.includes(noFlagsContinuation));
  assert.ok(group?.core.some(item => item.lane === 'editorUnit' && item.id === noFlagsContinuation));
  assert.ok(group?.gaps.some(gap => /parent editor rather than the ManageCaseFlags child/.test(gap)));
  assert.ok(!group?.gaps.some(gap => /Next-button absence assertion remains unproven/.test(gap)));
  const addCommentsSource = group?.legacy.find(source => source.path.endsWith('/add-comments/add-comments.component.spec.ts'));
  const exactLimitMapping = addCommentsSource?.caseMappings.find(mapping => mapping.sourceScenario.includes('comments equal a 200-character limit'));
  assert.equal(exactLimitMapping?.status, 'mapped');
  assert.ok(exactLimitMapping?.note.includes('rendered textarea'));
  const optionalLabelMappings = addCommentsSource?.caseMappings.filter(mapping => mapping.sourceScenario.includes('(optional)')) ?? [];
  assert.equal(optionalLabelMappings.length, 2);
  assert.ok(optionalLabelMappings.every(mapping => mapping.status === 'mapped' &&
    mapping.coreIds.includes('Case flag comments entry contracts renders the optional marker only for optional comments')));
  const addCommentsMappings = addCommentsSource?.caseMappings ?? [];
  const overLimitMapping = addCommentsMappings.find(mapping => mapping.sourceScenario.includes('comments exceed a 200-character limit'));
  assert.ok(overLimitMapping?.status === 'mapped' && overLimitMapping.coreIds.includes(
    'Case flag comments entry contracts renders a character-limit error for comments over 200 characters whether they are required or optional'));
  const externalTitleMapping = addCommentsMappings.find(mapping => mapping.sourceScenario.includes('set addCommentsTitle'));
  assert.ok(externalTitleMapping?.status === 'mapped' && externalTitleMapping.coreIds.includes(
    'Case flag comments entry contracts uses the external support-request title in the rendered label'));
  const warningMappings = addCommentsMappings.filter(mapping => mapping.sourceScenario.includes('warning text'));
  assert.equal(warningMappings.length, 5);
  assert.ok(warningMappings.every(mapping => mapping.status === 'mapped' && mapping.coreIds.includes(
    'Case flag comments entry contracts shows the warning only for enabled internal case-worker views that are not internal-only Other flags')));
  const nextMappings = addCommentsMappings.filter(mapping => mapping.sourceScenario.includes('onNext method') ||
    mapping.sourceScenario.includes('super next method'));
  assert.equal(nextMappings.length, 3);
  assert.ok(nextMappings.every(mapping => mapping.status === 'mapped' && mapping.coreIds.includes(
    'Case flag comments entry contracts advances the child journey only when comment validation succeeds')));
  const confirmStatusSource = group?.legacy.find(source => source.path.includes('/confirm-flag-status/'));
  const defaultStatusMappings = confirmStatusSource?.caseMappings.filter(mapping => /default status/.test(mapping.sourceScenario)) ?? [];
  assert.equal(defaultStatusMappings.length, 2);
  assert.equal(new Set(defaultStatusMappings.map(mapping => mapping.coreIds[0])).size, 1);
  const statusCreate = confirmStatusSource?.caseMappings.find(mapping => mapping.sourceScenario === 'should create component');
  assert.ok(statusCreate?.status === 'partial' && statusCreate.coreIds.includes(
    'Case flag status confirmation contracts preselects the Requested or Active workflow status'));
  const statusNextMappings = confirmStatusSource?.caseMappings.filter(mapping => mapping.sourceScenario.includes('onNext method') ||
    mapping.sourceScenario.includes('super next method')) ?? [];
  assert.equal(statusNextMappings.length, 3);
  assert.ok(statusNextMappings.every(mapping => mapping.status === 'mapped' && mapping.coreIds.includes(
    'Case flag status confirmation contracts advances the child journey only when status validation succeeds')));
  const flagStateSource = group?.legacy.find(source => source.path.endsWith('/case-flag-state.service.spec.ts'));
  const resetCacheMapping = flagStateSource?.caseMappings.find(mapping => mapping.sourceScenario.includes('calling resetCache'));
  assert.ok(resetCacheMapping?.status === 'mapped' && resetCacheMapping.coreIds.includes(
    'Case editor submission data contract clears a previous event snapshot when a new case flag journey starts'));
  const translationSource = group?.legacy.find(source => source.path.endsWith('/update-flag-add-translation-form.component.spec.ts'));
  assert.equal(translationSource?.caseMappings.length, 7);
  const translationMappings = translationSource?.caseMappings ?? [];
  assert.ok(translationMappings[0].status === 'partial' && translationMappings[0].coreIds.includes(
    'Case flag translation form restores the selected flag translations and balances the parent journey page'));
  assert.ok(translationMappings.slice(1, 3).every(mapping => mapping.status === 'mapped' && mapping.coreIds.includes(
    'Case flag translation form restores the selected flag translations and balances the parent journey page')));
  assert.ok(translationMappings.slice(3, 6).every(mapping => mapping.status === 'mapped' && mapping.coreIds.includes(
    'Case flag translation form renders all four translation fields and their character-limit errors at 201 but not 200')));
  assert.ok(translationMappings[6].status === 'mapped' && translationMappings[6].coreIds.includes(
    'Case flag translation form reports all four overlength entries and does not advance the child journey'));
  const mappedStringCoreIds = new Set(group?.legacy.flatMap(source => source.caseMappings.filter(mapping => mapping.status === 'mapped')
    .flatMap(mapping => mapping.coreIds.filter(id => typeof id === 'string'))) ?? []);
  assert.ok([...mappedStringCoreIds].every(id => group?.core.some(contract => contract.lane === 'editorUnit' && contract.id === id)));
  assert.ok(group?.core.every(contract => inventory.editorUnit.required.includes(contract.id)));
  assert.ok(group?.core.some(contract => contract.id === 'Case flag status confirmation contracts accepts a reason at exactly 200 characters'));
  assert.ok(group?.legacy.flatMap(source => source.skippedScenarios).some(title => /sign language/i.test(title)));
  assert.ok(group?.gaps.some(gap => /Additional active source assertions remain unmapped or partial/.test(gap)));
  assert.ok(group?.gaps.some(gap => /release approval and human acceptance remain open/.test(gap)));
});

test('Toolkit case-flag selection and interpreter parity registers only directly exercised source assertions', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'toolkit-case-flag-selection-native-crosswalk');
  const expectedContracts = [
    'Case flag selection parity emits parent state and optional-comment decisions for eligible selected flags',
    'Case flag selection parity filters Other and enforces party visibility checkbox rules',
    'Case flag selection parity resolves party flag types using the case-type service code',
    'Case flag writer rendered journey uses each previously selected nested flag as the localized next-step heading',
    'Case flag writer rendered journey renders the stored Welsh flag title when Welsh is selected before the flag is chosen',
    'Case flag writer rendered journey keeps the flag selection title unchanged until Next',
    'Case flag writer rendered journey falls back to the English flag title when Welsh text is missing',
    'Case flag interpreter parity renders matching English and Welsh options and keeps English-only values selectable in Welsh',
    'Case flag interpreter parity renders disabled no-results options for unmatched English and Welsh searches',
    'Case flag interpreter parity keeps the autocomplete panel hidden while the search is below three characters',
    'Case flag interpreter parity renders the page title in the selected language and falls back when a translation is missing',
    'Case flag interpreter parity renders manual entry errors at 81 characters and clears them at the limit or when hidden',
    'Case flag interpreter parity validates before advancing and rejects simultaneous reference and manual entries',
    'Case flag interpreter parity renders an error when no interpreter language is selected',
    'Case flag priority migration contract keeps stable order within the active-PVP and non-PVP party groups',
    'Case flag priority migration contract preserves a single party when it has no flags',
    'Case flag priority migration contract preserves party order when multiple parties have no flags',
    'Case flag priority migration contract sorts each party flags by date without changing party order',
    'Case flag type selection contracts delegates valid and invalid Next and returns to the parent page only at the root selection boundary',
    'Case flag type selection contracts restores a nested selection and sibling choices on Previous'
  ];
  const covered = group.sourceCaseCrosswalk.filter(item => expectedContracts.includes(item.coreId));
  assert.deepEqual(group.core.filter(item => expectedContracts.includes(item.id)).map(item => item.id), expectedContracts);
  assert.equal(covered.length, 50);
  assert.equal(covered.filter(item => item.status === 'mapped').length, 49);
  assert.equal(covered.filter(item => item.status === 'partial').length, 1);
  const selectFlagTypeSpec = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/case-flag/components/select-flag-type/select-flag-type.component.spec.ts';
  const selectFlagTypeCases = group.sourceCaseCrosswalk.filter(item => item.sourceSpec === selectFlagTypeSpec);
  const skippedCachedTitle = selectFlagTypeCases.find(item => item.sourceScenario ===
    'should cache selected flag type from the FormControl on every onNext() call and display its name as title subsequently');
  assert.equal(skippedCachedTitle?.status, 'skipped');
  assert.equal(skippedCachedTitle?.coreId, null);
  const selectFlagTypeSkipped = selectFlagTypeCases.filter(item => item.status === 'skipped').map(item => item.sourceScenario).sort();
  assert.deepEqual(selectFlagTypeSkipped, [
    'should emit to parent with a list of values if a flag type that has a list of values is selected',
    'should cache selected flag type from the FormControl on every onNext() call and display its name as title subsequently'
  ].sort());
  const workflowGroup = ledger.groups.find(item => item.id === 'toolkit-case-flag-workflow-parity');
  const workflowSelect = workflowGroup.legacy.find(item => item.path === selectFlagTypeSpec);
  assert.deepEqual([...workflowSelect.skippedScenarios].sort(), selectFlagTypeSkipped);
  for (const nativeMapping of selectFlagTypeCases.filter(item => item.status !== 'skipped')) {
    const workflowMapping = workflowSelect.caseMappings.find(item => nativeMapping.sourceScenario.includes(item.sourceScenario));
    assert.equal(workflowMapping?.status, nativeMapping.status === 'unmapped' ? 'gap' : nativeMapping.status, nativeMapping.sourceScenario);
    assert.deepEqual(workflowMapping?.coreIds, nativeMapping.coreId ? [nativeMapping.coreId] : [], nativeMapping.sourceScenario);
  }
  const expectedRemainingSelectionMappings = [
    ['should call super next method when errorMessages length is 0', 'Case flag type selection contracts delegates valid and invalid Next and returns to the parent page only at the root selection boundary'],
    ['should not call super next method when errorMessages length is not 0', 'Case flag type selection contracts delegates valid and invalid Next and returns to the parent page only at the root selection boundary'],
    ['should set the flagTypes property correctly', 'Case flag location and reference-data contracts uses an explicit HMCTS service ID for party flags and skips the service lookup'],
    ['should set the cachedFlagType property correctly', 'Case flag writer migration contract restores a nested selected flag path when returning to the earlier wizard page']
  ];
  for (const [sourceScenario, coreId] of expectedRemainingSelectionMappings) {
    const mapping = selectFlagTypeCases.find(item => item.sourceScenario === sourceScenario);
    assert.deepEqual([mapping?.status, mapping?.coreId], ['mapped', coreId], sourceScenario);
  }
  const selectTypeCreate = selectFlagTypeCases.find(item => item.sourceScenario === 'should create component');
  assert.deepEqual([selectTypeCreate?.status, selectTypeCreate?.coreId], [
    'partial', 'Case flag selection parity renders the no-selection error on the flag-type screen'
  ]);
  const rootPrevious = selectFlagTypeCases.find(item => item.sourceScenario ===
    'should call super.previous when subJourneyIndex is less than or equal to 0');
  assert.deepEqual([rootPrevious?.status, rootPrevious?.coreId], [
    'partial', 'Case flag writer migration contract handles the back button for the start page and the flag-type subjourney boundary'
  ]);
  const nestedPrevious = selectFlagTypeCases.find(item => item.sourceScenario ===
    'should not call super.previous when subJourneyIndex is greater than 0');
  assert.deepEqual([nestedPrevious?.status, nestedPrevious?.coreId], [
    'partial', 'Case flag type selection contracts restores a nested selection and sibling choices on Previous'
  ]);
  const expectedSelectionMappings = [
    ['should set selected flag type if radio button selected for "Other"', 'Case flag selection parity filters Other and enforces party visibility checkbox rules'],
    ['should set selected flag type if radio button selected but not for "Other"', 'Case flag selection parity emits parent state and optional-comment decisions for eligible selected flags'],
    ['should emit to parent if the validation succeeds and a non-parent flag type is selected', 'Case flag selection parity emits parent state and optional-comment decisions for eligible selected flags'],
    ['should retrieve the list of party-level flag types if selected flags location is of type "Party"', 'Case flag selection parity resolves party flag types using the case-type service code'],
    ['should set flag selection title using the stored Welsh value for a flag name if the selected language is Welsh', 'Case flag writer rendered journey renders the stored Welsh flag title when Welsh is selected before the flag is chosen'],
    ['should set flag selection title using the stored English value for a flag name if none is available in Welsh', 'Case flag writer rendered journey falls back to the English flag title when Welsh text is missing'],
    ['should not change flag selection title if the user changes flag type selection but does not click "Next"', 'Case flag writer rendered journey keeps the flag selection title unchanged until Next'],
    ['should handle previous flag type selection correctly when path == 1', 'Case flag type selection contracts restores a saved child after navigating back to the parent flag type']
  ];
  for (const [sourceScenario, coreId] of expectedSelectionMappings) {
    const mapping = selectFlagTypeCases.find(item => item.sourceScenario === sourceScenario);
    assert.equal(mapping?.status, 'mapped', `${sourceScenario} must be mapped`);
    assert.equal(mapping?.coreId, coreId, `${sourceScenario} must point to its direct Core assertion`);
  }
  const deepPreviousMapping = selectFlagTypeCases.find(item => item.sourceScenario ===
    'should handle previous flag type selection correctly when path > 1');
  assert.deepEqual([deepPreviousMapping?.status, deepPreviousMapping?.coreId], [
    'mapped', 'Case flag type selection contracts restores a nested selection and sibling choices on Previous'
  ]);
  const interpreterCases = group.sourceCaseCrosswalk.filter(item => item.sourceSpec.endsWith('search-language-interpreter.component.spec.ts'));
  assert.deepEqual(interpreterCases.slice(2, 10).map(item => item.coreId), [
    'Case flag interpreter parity renders matching English and Welsh options and keeps English-only values selectable in Welsh',
    'Case flag interpreter parity renders disabled no-results options for unmatched English and Welsh searches',
    'Case flag interpreter parity renders matching English and Welsh options and keeps English-only values selectable in Welsh',
    'Case flag interpreter parity renders disabled no-results options for unmatched English and Welsh searches',
    'Case flag interpreter parity renders matching English and Welsh options and keeps English-only values selectable in Welsh',
    'Case flag interpreter parity renders matching English and Welsh options and keeps English-only values selectable in Welsh',
    'Case flag interpreter parity renders disabled no-results options for unmatched English and Welsh searches',
    'Case flag interpreter parity keeps the autocomplete panel hidden while the search is below three characters'
  ]);
  assert.ok(interpreterCases.slice(16, 20).every(item => item.status === 'mapped' &&
    item.coreId === 'Case flag interpreter parity renders the page title in the selected language and falls back when a translation is missing'));
  assert.ok(interpreterCases[0].status === 'mapped' && interpreterCases[0].coreId ===
    'Case flag interpreter parity renders the page title in the selected language and falls back when a translation is missing');
  assert.ok(interpreterCases[10].status === 'mapped' && interpreterCases[10].coreId ===
    'Case flag interpreter parity renders an error when no interpreter language is selected');
  assert.ok(interpreterCases[14].status === 'mapped' && interpreterCases[14].coreId ===
    'Case flag interpreter parity validates before advancing and rejects simultaneous reference and manual entries');
  assert.ok([1, 11, 12, 13, 15].every(index => interpreterCases[index].status === 'mapped' &&
    interpreterCases[index].coreId === 'Case flag interpreter parity renders manual entry errors at 81 characters and clears them at the limit or when hidden'));
  assert.ok(interpreterCases.slice(20, 23).every(item => item.status === 'mapped' &&
    item.coreId === 'Case flag interpreter parity validates before advancing and rejects simultaneous reference and manual entries'));
  assert.equal(group.sourceCaseCrosswalk.filter(item => item.status === 'mapped').length, 72);
  assert.equal(group.sourceCaseCrosswalk.filter(item => item.status === 'partial').length, 4);
  assert.equal(group.sourceCaseCrosswalk.filter(item => item.status === 'unmapped').length, 0);
  const skippedInventory = group.legacy.flatMap(source => source.skippedScenarios.map(sourceScenario => `${source.path}\n${sourceScenario}`)).sort();
  const skippedCrosswalk = group.sourceCaseCrosswalk.filter(item => item.status === 'skipped')
    .map(item => `${item.sourceSpec}\n${item.sourceScenario}`).sort();
  assert.equal(skippedCrosswalk.length, 3);
  assert.deepEqual(skippedCrosswalk, skippedInventory);
  const pvpSource = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/case-flag/utils/case-flag-priority.utils.spec.ts';
  const pvpMappings = group.sourceCaseCrosswalk.filter(item => item.sourceSpec === pvpSource);
  for (const [scenario, coreId] of [
    ['should keep stable order among multiple active PVP parties and among non-PVP parties', 'Case flag priority migration contract keeps stable order within the active-PVP and non-PVP party groups'],
    ['should keep single-party no-flags scenario unchanged', 'Case flag priority migration contract preserves a single party when it has no flags'],
    ['should keep multi-party no-flags scenarios unchanged', 'Case flag priority migration contract preserves party order when multiple parties have no flags'],
    ['should keep party ordering unchanged while sorting each party by creation date', 'Case flag priority migration contract sorts each party flags by date without changing party order']
  ]) assert.ok(pvpMappings.some(item => item.sourceScenario === scenario && item.status === 'mapped' && item.coreId === coreId));
  assert.equal(group.legacy.find(item => item.path.endsWith('select-flag-type.component.spec.ts')).skippedScenarios.length, 2);
  assert.equal(group.legacy.find(item => item.path.endsWith('search-language-interpreter.component.spec.ts')).skippedScenarios.length, 1);
});

test('Toolkit current shared utilities retain exact case mappings and source title discrepancy', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const requiredSpecs = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const toolkit = ledger.sources.toolkit;
  const revision = 'b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc';
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/utils.spec.ts';
  const hash = '46e6ced376d8ffb31e2b3dbeca148939c9dccdbb8ce9b5da84a5b9817ab72cb0';
  const counts = { active: 29, skipped: 0 };
  const current = toolkit.sourceOverlays.find(item => item.revision === revision);
  const group = ledger.groups.find(item => item.id === 'toolkit-current-shared-utils');
  const caseEdit = 'Toolkit Case Edit support parity CaseAccessUtils ';
  const expected = [
    [7, "safeJsonParse", "returns fallback when value is null", 1, "mapped", ["safeJsonParse returns the supplied fallback for missing and invalid input"]],
    [12, "safeJsonParse", "parses valid JSON", 1, "mapped", ["safeJsonParse preserves valid JSON values including primitives"]],
    [17, "safeJsonParse", "returns fallback when value is invalid JSON", 1, "mapped", ["safeJsonParse returns the supplied fallback for missing and invalid input"]],
    [26, "isInternalUser", "is false when no user details", 1, "mapped", ["Toolkit internal-user parity rejects missing user details"]],
    [31, "isInternalUser", "is true when user has no roles", 1, "mapped", ["Toolkit internal-user parity accepts a user with no roles"]],
    [36, "isInternalUser", "is false when user has case manager role", 1, "mapped", ["Toolkit internal-user parity rejects a case manager"]],
    [41, "isInternalUser", "is false when user has judge role", 1, "mapped", ["Toolkit internal-user parity rejects a judge role"]],
    [46, "isInternalUser", "is true when user has some other role that is not a judge or case manager", 1, "mapped", ["Toolkit internal-user parity accepts an unrelated role"]],
    [51, "isInternalUser", "is false when user has an enforcement role name", 1, "mapped", ["Toolkit internal-user parity follows the source assertion for an enforcement-named role"]],
    [60, "isWorkAllocationUser", "is false when no user details", 2, "mapped", ["Toolkit work-allocation user parity rejects missing user details"]],
    [65, "isWorkAllocationUser", "is false when user has no roles", 1, "mapped", ["Toolkit work-allocation user parity rejects a user with no roles"]],
    [70, "isWorkAllocationUser", "is false when user has case manager role", 2, "mapped", ["Toolkit work-allocation user parity rejects case managers even when they also have an eligible role"]],
    [75, "isWorkAllocationUser", "is false when user has no specified work allocation role", 1, "mapped", ["Toolkit work-allocation user parity rejects an unrelated caseworker role"]],
    [80, "isWorkAllocationUser", "is true when user has a specified work allocation role", 1, "mapped", ["Toolkit work-allocation user parity accepts each of the five Toolkit work-allocation roles"]],
    [100, "getMappedRoleCategories", "should return a role category when role category is present", 1, "mapped", [caseEdit + "maps caseworker role categories"]],
    [109, "getMappedRoleCategories", "should return a role category when role category is not present", 1, "mapped", [caseEdit + "maps solicitor role categories"]],
    [118, "getMappedRoleCategories", "should return LEGAL_OPERATIONS as default", 1, "mapped", [caseEdit + "retains the legal operations default mapping"]],
    [127, "getMappedRoleCategories", "should return ADMIN as response", 1, "mapped", [caseEdit + "maps admin and caseworker categories together"]],
    [136, "getMappedRoleCategories", "should return CITIZEN as response", 1, "mapped", [caseEdit + "maps citizen role categories"]],
    [145, "getMappedRoleCategories", "should return CTSC as response", 1, "mapped", [caseEdit + "maps CTSC role categories"]],
    [154, "getMappedRoleCategories", "should return multiple categories as response", 1, "mapped", [caseEdit + "maps multiple role categories in source order"]],
    [164, "getMappedRoleCategories", "should return ENFORCEMENT role category when role keyword is present", 1, "mapped", ["Case access public utility contract maps the enforcement keyword to the enforcement role category"]],
    [177, "getAMRoleName", "should return judicial role name", 1, "mapped", [caseEdit + "creates the judicial access role name"]],
    [182, "getAMRoleName", "should return citizen role name", 1, "mapped", [caseEdit + "creates the citizen access role name"]],
    [187, "getAMRoleName", "should return professional role name", 1, "mapped", [caseEdit + "creates the professional access role name"]],
    [192, "getAMRoleName", "should return legal-ops role name", 1, "mapped", [caseEdit + "creates the legal operations access role name"]],
    [197, "getAMRoleName", "should return admin role name", 1, "mapped", [caseEdit + "creates the admin access role name"]],
    [202, "getAMRoleName", "should return ctsc role name", 1, "mapped", [caseEdit + "creates the CTSC access role name"]],
    [207, "getAMRoleName", "should return enforcement role name", 1, "mapped", ["Case access public utility contract builds the enforcement access-manager role name"]]
  ];

  assert.deepEqual(toolkit.testFiles.filter(item => item.path === path)
    .map(item => [item.disposition, item.sourceSpecSha256, item.caseInventory]),
  [['mapped', '023c9f40521dd2299f05c5a2bafe21dd44f0ac221e20a1535bf0de6faae0138f', { active: 3, skipped: 0 }]]);
  const historical = toolkit.testFiles.find(item => item.path === path);
  assert.deepEqual(historical.caseMappings.map(item => [item.sourceScenario, item.status, item.coreIds]), [
    ['returns fallback when value is null', 'mapped', ['safeJsonParse returns the supplied fallback for missing and invalid input']],
    ['parses valid JSON', 'mapped', ['safeJsonParse preserves valid JSON values including primitives']],
    ['returns fallback when value is invalid JSON', 'mapped', ['safeJsonParse returns the supplied fallback for missing and invalid input']]
  ]);
  assert.deepEqual(current?.testFiles.filter(item => item.path === path)
    .map(item => [item.disposition, item.sourceSpecSha256, item.caseInventory]), [['mapped', hash, counts]]);
  assert.equal(group?.legacy.length, 1);
  const [source] = group.legacy;
  assert.match(source.runner, new RegExp(revision));
  assert.deepEqual([source.path, source.sourceSpecSha256, source.caseInventory, source.scenarios],
    [path, hash, counts, expected.map(item => item[2])]);
  assert.deepEqual(source.caseMappings.map(item => [
    item.sourceLine, item.sourceContext, item.sourceScenario, item.sourceOccurrence, item.status, item.coreIds
  ]), expected);
  assert.deepEqual(Object.fromEntries(['mapped', 'partial', 'unmapped'].map(status =>
    [status, source.caseMappings.filter(item => item.status === status).length])),
  { mapped: 29, partial: 0, unmapped: 0 });
  assert.match(source.caseMappings.find(item => item.sourceLine === 51)?.note ?? '', /title says false.*assertion expects a truthy result/);
  const ids = new Set(source.caseMappings.flatMap(item => item.coreIds));
  assert.deepEqual(group.core.map(item => item.id), [...ids]);
  for (const { lane, id } of group.core) {
    assert.equal(lane, id.startsWith('safeJsonParse ') ? 'unit' : 'editorUnit', id);
    assert.ok(inventory[lane].required.includes(id), id);
    if (lane === 'editorUnit') assert.ok(requiredSpecs.includes(id), id);
  }
  assert.ok(group.gaps.some(gap => /Live work-allocation routing and enforcement authorization policies remain open/.test(gap)));
  assert.equal(group.owner.acceptance, 'pending');
  assert.equal(group.consumerAcceptance, 'pending');
});

test('Toolkit current shared utilities retain exact case mappings and unresolved access policy', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const requiredSpecs = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const toolkit = ledger.sources.toolkit;
  const revision = 'b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc';
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/utils.spec.ts';
  const hash = '46e6ced376d8ffb31e2b3dbeca148939c9dccdbb8ce9b5da84a5b9817ab72cb0';
  const counts = { active: 29, skipped: 0 };
  const current = toolkit.sourceOverlays.find(item => item.revision === revision);
  const group = ledger.groups.find(item => item.id === 'toolkit-current-shared-utils');
  const caseEdit = 'Toolkit Case Edit support parity CaseAccessUtils ';
  const expected = [
    [7, "safeJsonParse", "returns fallback when value is null", 1, "mapped", ["safeJsonParse returns the supplied fallback for missing and invalid input"]],
    [12, "safeJsonParse", "parses valid JSON", 1, "mapped", ["safeJsonParse preserves valid JSON values including primitives"]],
    [17, "safeJsonParse", "returns fallback when value is invalid JSON", 1, "mapped", ["safeJsonParse returns the supplied fallback for missing and invalid input"]],
    [26, "isInternalUser", "is false when no user details", 1, "mapped", ["Toolkit internal-user parity rejects missing user details"]],
    [31, "isInternalUser", "is true when user has no roles", 1, "mapped", ["Toolkit internal-user parity accepts a user with no roles"]],
    [36, "isInternalUser", "is false when user has case manager role", 1, "mapped", ["Toolkit internal-user parity rejects a case manager"]],
    [41, "isInternalUser", "is false when user has judge role", 1, "mapped", ["Toolkit internal-user parity rejects a judge role"]],
    [46, "isInternalUser", "is true when user has some other role that is not a judge or case manager", 1, "mapped", ["Toolkit internal-user parity accepts an unrelated role"]],
    [51, "isInternalUser", "is false when user has an enforcement role name", 1, "mapped", ["Toolkit internal-user parity follows the source assertion for an enforcement-named role"]],
    [60, "isWorkAllocationUser", "is false when no user details", 2, "mapped", ["Toolkit work-allocation user parity rejects missing user details"]],
    [65, "isWorkAllocationUser", "is false when user has no roles", 1, "mapped", ["Toolkit work-allocation user parity rejects a user with no roles"]],
    [70, "isWorkAllocationUser", "is false when user has case manager role", 2, "mapped", ["Toolkit work-allocation user parity rejects case managers even when they also have an eligible role"]],
    [75, "isWorkAllocationUser", "is false when user has no specified work allocation role", 1, "mapped", ["Toolkit work-allocation user parity rejects an unrelated caseworker role"]],
    [80, "isWorkAllocationUser", "is true when user has a specified work allocation role", 1, "mapped", ["Toolkit work-allocation user parity accepts each of the five Toolkit work-allocation roles"]],
    [100, "getMappedRoleCategories", "should return a role category when role category is present", 1, "mapped", [caseEdit + "maps caseworker role categories"]],
    [109, "getMappedRoleCategories", "should return a role category when role category is not present", 1, "mapped", [caseEdit + "maps solicitor role categories"]],
    [118, "getMappedRoleCategories", "should return LEGAL_OPERATIONS as default", 1, "mapped", [caseEdit + "retains the legal operations default mapping"]],
    [127, "getMappedRoleCategories", "should return ADMIN as response", 1, "mapped", [caseEdit + "maps admin and caseworker categories together"]],
    [136, "getMappedRoleCategories", "should return CITIZEN as response", 1, "mapped", [caseEdit + "maps citizen role categories"]],
    [145, "getMappedRoleCategories", "should return CTSC as response", 1, "mapped", [caseEdit + "maps CTSC role categories"]],
    [154, "getMappedRoleCategories", "should return multiple categories as response", 1, "mapped", [caseEdit + "maps multiple role categories in source order"]],
    [164, "getMappedRoleCategories", "should return ENFORCEMENT role category when role keyword is present", 1, "mapped", ["Case access public utility contract maps the enforcement keyword to the enforcement role category"]],
    [177, "getAMRoleName", "should return judicial role name", 1, "mapped", [caseEdit + "creates the judicial access role name"]],
    [182, "getAMRoleName", "should return citizen role name", 1, "mapped", [caseEdit + "creates the citizen access role name"]],
    [187, "getAMRoleName", "should return professional role name", 1, "mapped", [caseEdit + "creates the professional access role name"]],
    [192, "getAMRoleName", "should return legal-ops role name", 1, "mapped", [caseEdit + "creates the legal operations access role name"]],
    [197, "getAMRoleName", "should return admin role name", 1, "mapped", [caseEdit + "creates the admin access role name"]],
    [202, "getAMRoleName", "should return ctsc role name", 1, "mapped", [caseEdit + "creates the CTSC access role name"]],
    [207, "getAMRoleName", "should return enforcement role name", 1, "mapped", ["Case access public utility contract builds the enforcement access-manager role name"]]
  ];

  assert.deepEqual(toolkit.testFiles.filter(item => item.path === path)
    .map(item => [item.disposition, item.sourceSpecSha256, item.caseInventory]),
  [['mapped', '023c9f40521dd2299f05c5a2bafe21dd44f0ac221e20a1535bf0de6faae0138f', { active: 3, skipped: 0 }]]);
  assert.deepEqual(current?.testFiles.filter(item => item.path === path)
    .map(item => [item.disposition, item.sourceSpecSha256, item.caseInventory]), [['mapped', hash, counts]]);
  assert.equal(group?.legacy.length, 1);
  const [source] = group.legacy;
  assert.match(source.runner, new RegExp(revision));
  assert.deepEqual([source.path, source.sourceSpecSha256, source.caseInventory, source.scenarios],
    [path, hash, counts, expected.map(item => item[2])]);
  assert.deepEqual(source.caseMappings.map(item => [
    item.sourceLine, item.sourceContext, item.sourceScenario, item.sourceOccurrence, item.status, item.coreIds
  ]), expected);
  assert.deepEqual(Object.fromEntries(['mapped', 'partial', 'unmapped'].map(status =>
    [status, source.caseMappings.filter(item => item.status === status).length])),
  { mapped: 29, partial: 0, unmapped: 0 });
  assert.match(source.caseMappings.find(item => item.sourceLine === 51)?.note ?? '', /title says false.*truthy/);
  const ids = new Set(source.caseMappings.flatMap(item => item.coreIds));
  assert.deepEqual(group.core.map(item => item.id), [...ids]);
  for (const { lane, id } of group.core) {
    assert.equal(lane, id.startsWith('safeJsonParse ') ? 'unit' : 'editorUnit', id);
    assert.ok(inventory[lane].required.includes(id), id);
    if (lane === 'editorUnit') assert.ok(requiredSpecs.includes(id), id);
  }
  assert.ok(group.gaps.some(gap => /Live work-allocation routing and enforcement authorization policies remain open/.test(gap)));
  assert.equal(group.owner.acceptance, 'pending');
  assert.equal(group.consumerAcceptance, 'pending');
});

test('Toolkit Case Edit support inventory maps all 30 pinned scenarios to required Core contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const contracts = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const requiredSpecs = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'toolkit-case-edit-support-parity');
  /** @type {Array<[string, string, number]>} */
  const expected = [
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/case-editor/case-access-utils/index.spec.ts', '29e33bb4245214d450a68b7eeec935e5d73d6b0812cba9a22e10916aba5e26e8', 16],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/case-editor/case-edit-utils/case-edit.utils.spec.ts', '86ab8fe859c232f5bcd03aca8d5e79de2474737a8a20929ee1334cee4dc9f4bf', 10],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/case-editor/domain/wizard-page.model.spec.ts', 'd3c7018b289e5b01e84ca342885743519155ac87725bc948ac30da4f436963b3', 3],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/case-editor/services/wizard-factory.service.spec.ts', '8780a01c880a8473c162f1a4bc7b6e2f8471e06876668af5fc488e439a33b3e1', 1]
  ];
  assert.ok(group);
  assert.equal(group.legacy.length, expected.length);
  let mappedCount = 0;
  let partialCount = 0;
  const partialMappings = [];
  for (const [path, hash, active] of expected) {
    const inventoryRecord = ledger.sources.toolkit.testFiles.find(item => item.path === path);
    const source = group.legacy.find(item => item.path === path);
    assert.equal(inventoryRecord?.disposition, 'mapped', path);
    assert.equal(inventoryRecord?.sourceSpecSha256, hash, path);
    assert.deepEqual(inventoryRecord?.caseInventory, { active, skipped: 0 }, path);
    assert.equal(source?.sourceSpecSha256, hash, path);
    assert.deepEqual(source?.caseInventory, { active, skipped: 0 }, path);
    assert.equal(source?.scenarios.length, active, `${path}: source scenarios inventoried`);
    assert.equal(source?.caseMappings.length, active, `${path}: case mappings inventoried`);
    assert.deepEqual(source?.caseMappings.map(item => item.sourceScenario), source?.scenarios, `${path}: mappings preserve source scenario order`);
    for (const mapping of source?.caseMappings ?? []) {
      assert.ok(['mapped', 'partial'].includes(mapping.status), `${path}: ${mapping.sourceScenario}`);
      assert.ok(mapping.coreIds.length > 0, `${path}: ${mapping.sourceScenario} has a Core contract`);
      for (const id of mapping.coreIds) assert.ok(group.core.some(contract => contract.lane === 'editorUnit' && contract.id === id), `${path}: unknown group contract ${id}`);
      mappedCount += Number(mapping.status === 'mapped');
      partialCount += Number(mapping.status === 'partial');
      if (mapping.status === 'partial') partialMappings.push(mapping);
    }
  }
  assert.equal(mappedCount, 30);
  assert.equal(partialCount, 0);
  assert.equal(group.core.length, 30);
  for (const contract of group.core) {
    assert.ok(contracts.editorUnit.required.includes(contract.id), `not required: ${contract.id}`);
    assert.ok(requiredSpecs.includes(contract.id), `not registered in editor required specs: ${contract.id}`);
  }
  assert.ok(group.gaps.some(gap => /only beginTime/.test(gap)));
  assert.ok(group.gaps.some(gap => /consumer wiring/.test(gap)));
});

test('Toolkit payment field adapters map both pinned source inventories to required Core contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const contracts = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const requiredSpecs = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'toolkit-payment-field-adapter-parity');
  /** @type {Array<[string, string, number, string[]]>} */
  const expected = [
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/payment/case-payment-history-viewer-field.component.spec.ts', '3f1e3e29b34561ea3669b0581d81dee4be3ddedf776ecb5d6128dbeeaab2837d', 7, [
      'should render Payments web component',
      'Returns correct base url',
      'returns correct bulkscan url',
      'returns correct refunds url',
      'returns correct notification url',
      'returns empty roles when not initialized',
      'returns empty email when not initialized'
    ]],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/waystopay/waystopay-field.component.spec.ts', '097e1376f538175027f0a59e3cec0ec6f76586056adc69db004808d3d7141129', 5, [
      'Returns correct base url',
      'returns correct bulkscan url',
      'returns correct refunds url',
      'returns empty roles when not initialized',
      'returns empty email when not initialized'
    ]]
  ];
  assert.ok(group);
  assert.equal(group.legacy.length, 2);
  let mappedCount = 0;
  for (const [path, hash, active, scenarios] of expected) {
    const inventoryRecord = ledger.sources.toolkit.testFiles.find(item => item.path === path);
    const source = group.legacy.find(item => item.path === path);
    assert.equal(inventoryRecord?.disposition, 'mapped', path);
    assert.equal(inventoryRecord?.sourceSpecSha256, hash, path);
    assert.deepEqual(inventoryRecord?.caseInventory, { active, skipped: 0 }, path);
    assert.equal(source?.sourceSpecSha256, hash, path);
    assert.deepEqual(source?.caseInventory, { active, skipped: 0 }, path);
    assert.equal(source?.scenarios.length, active, `${path}: source scenarios inventoried`);
    assert.deepEqual(source?.scenarios, scenarios, `${path}: exact pinned source scenario titles`);
    assert.equal(source?.caseMappings.length, active, `${path}: case mappings inventoried`);
    assert.deepEqual(source?.caseMappings.map(item => item.sourceScenario), source?.scenarios, `${path}: mapping order matches source order`);
    for (const mapping of source?.caseMappings ?? []) {
      assert.equal(mapping.status, 'mapped', `${path}: ${mapping.sourceScenario}`);
      assert.equal(mapping.coreIds.length, 1, `${path}: ${mapping.sourceScenario} has one direct Core contract`);
      const id = mapping.coreIds[0];
      assert.ok(group.core.some(contract => contract.lane === 'editorUnit' && contract.id === id), `${path}: unknown group contract ${id}`);
      assert.ok(contracts.editorUnit.required.includes(id), `${path}: contract not required ${id}`);
      assert.ok(requiredSpecs.includes(id), `${path}: contract not registered ${id}`);
      mappedCount++;
    }
  }
  assert.equal(mappedCount, 12);
  assert.equal(group.core.length, 14, '12 source mappings plus existing supporting WaysToPay contracts');
  assert.ok(group.core.every(contract => contracts.editorUnit.required.includes(contract.id)));
  assert.ok(group.gaps.some(gap => /payment library integration/.test(gap)));
});

test('Toolkit current payment field adapters map exactly thirteen source assertions at the stub boundary', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const requiredSpecs = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const toolkit = ledger.sources.toolkit;
  const revision = '1323f52f622aa8ca2f3af9adef120edf8124d089';
  const current = toolkit.sourceOverlays.find(item => item.revision === revision);
  const group = ledger.groups.find(item => item.id === 'toolkit-current-payment-field-adapters');
  const prefix = 'Payment bindings migration contract ';
  /** @type {{path: string, hash: string, historicalHash: string, cases: [number, string, string][] }[]} */
  const expected = [
    {
      path: "projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/payment/case-payment-history-viewer-field.component.spec.ts",
      hash: "c046d5c559425ca7ee875b4d7bc092a315943e2bb59a2dda1b12db0cc51b73bf",
      historicalHash: "3f1e3e29b34561ea3669b0581d81dee4be3ddedf776ecb5d6128dbeeaab2837d",
      cases: [
        [80, "should render Payments web component", "passes every configured history input and fallback value through to payment"],
        [98, "Returns correct base url", "returns the configured history payment base URL"],
        [102, "returns correct bulkscan url", "returns the configured history bulk-scan URL"],
        [106, "returns correct refunds url", "returns the configured history refunds URL"],
        [110, "returns correct notification url", "returns the configured history notification URL"],
        [114, "returns empty roles when not initialized", "returns empty history roles when user details are not initialized"],
        [118, "returns empty email when not initialized", "returns an empty history email when user details are not initialized"]
      ]
    },
    {
      path: "projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/waystopay/waystopay-field.component.spec.ts",
      hash: "48417b234ea2e870629a8a20715229a39e7342d8a11cf95941e4201372a1c17d",
      historicalHash: "097e1376f538175027f0a59e3cec0ec6f76586056adc69db004808d3d7141129",
      cases: [
        [142, "Returns correct base url", "returns the configured ways-to-pay payment base URL"],
        [146, "returns correct bulkscan url", "returns the configured ways-to-pay bulk-scan URL"],
        [150, "returns correct refunds url", "returns the configured ways-to-pay refunds URL"],
        [154, "returns empty roles when not initialized", "returns empty ways-to-pay roles when user details are not initialized"],
        [158, "returns empty email when not initialized", "returns an empty ways-to-pay email when user details are not initialized"],
        [162, "should render and configure the Payments web component for a logged-in user", "passes the existing ways-to-pay input values through to payment"]
      ]
    }
  ];
  assert.equal(group?.legacy.length, 2);
  let caseCount = 0;
  const expectedCore = [];
  for (const { path, hash, historicalHash, cases } of expected) {
    const counts = { active: cases.length, skipped: 0 };
    assert.deepEqual(current?.testFiles.filter(item => item.path === path)
      .map(item => [item.disposition, item.sourceSpecSha256, item.caseInventory]), [['mapped', hash, counts]], path);
    assert.equal(toolkit.testFiles.find(item => item.path === path)?.sourceSpecSha256, historicalHash, path);
    const source = group.legacy.find(item => item.path === path);
    assert.match(source?.runner ?? '', new RegExp(revision));
    assert.deepEqual([source.sourceSpecSha256, source.caseInventory, source.scenarios],
      [hash, counts, cases.map(([, scenario]) => scenario)], path);
    assert.deepEqual(source.caseMappings.map(item => [item.sourceLine, item.sourceScenario, item.status, item.coreIds]),
      cases.map(([line, scenario, id]) => [line, scenario, 'mapped', [prefix + id]]), path);
    for (const [, , id] of cases) {
      expectedCore.push({ lane: 'editorUnit', id: prefix + id });
      assert.ok(inventory.editorUnit.required.includes(prefix + id), id);
      assert.ok(requiredSpecs.includes(prefix + id), id);
    }
    caseCount += cases.length;
  }
  assert.equal(caseCount, 13);
  assert.deepEqual(group.core, expectedCore);
  assert.ok(group.gaps.some(gap => /CCPay child stub/.test(gap) && /Real payment history/.test(gap)));
  assert.ok(group.gaps.some(gap => /Authenticated consumer/.test(gap)));
  assert.ok(group.gaps.some(gap => /Angular 22/.test(gap) && /6[.]4/.test(gap)));
  assert.equal(group.owner.acceptance, 'pending');
  assert.equal(group.consumerAcceptance, 'pending');
});

test('Toolkit rendered payment readers map all five pinned scenarios to required Core contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'toolkit-payment-rendered-ways-to-pay');
  const revision = 'b9ef152b2ea618b1ece97030fb6a00793c3bb931';
  const runner = 'tests/editor/runner.spec.mjs';
  /** @type {{path: string, hash: string, cases: [number, string, string][] }[]} */
  const expected = [
    {
      path: 'playwright_tests/tests/payment-contract.negative.spec.ts',
      hash: '2eaa767e1692ab938d6d3598afc58ca00fc017df54c6cd21ef8c8c2ba662311c',
      cases: [
        [6, 'shows WaysToPay empty-state guidance after an empty service-request response',
          'shows WaysToPay empty-state guidance without actions after an empty payment groups response'],
        [18, 'shows an empty payment history without a populated payment row',
          'shows the empty Payment History and recent-payment warning']
      ]
    },
    {
      path: 'playwright_tests/tests/payment-contract.positive.spec.ts',
      hash: 'dae30a7f874f383eb0b13f62b3d01b9b2517978c5678c76822032c6fd8b153ee',
      cases: [
        [6, 'renders an unpaid WaysToPay service request with its amount and review action',
          'renders the unpaid WaysToPay service request amount and Review action from payment groups'],
        [18, 'renders a populated payment response with reference, amount and status',
          'renders the populated Payment History reference, amount, status and date']
      ]
    },
    {
      path: 'playwright_tests/tests/viewer-payment.positive.spec.ts',
      hash: '618327c1b23e002e47ced6a85d66a83b8656eddb6457c15c32b6ec940d4d4857',
      cases: [
        [5, 'renders order summary values and payment warning',
          'renders Order Summary fee and total alongside empty Payment History through the CCD field readers']
      ]
    }
  ];

  assert.deepEqual(group?.legacy.map(source => source.path), expected.map(source => source.path));
  for (const { path, hash, cases } of expected) {
    const source = group.legacy.find(item => item.path === path);
    const sourceInventory = ledger.sources.toolkit.testFiles.find(item => item.path === path);
    const caseInventory = { active: cases.length, skipped: 0 };
    assert.deepEqual([sourceInventory?.disposition, sourceInventory?.sourceSpecSha256, sourceInventory?.caseInventory],
      ['mapped', hash, caseInventory], path);
    assert.deepEqual([source?.runner, source?.sourceSpecSha256, source?.caseInventory, source?.scenarios],
      [`Pinned Toolkit Playwright source at ${revision}`, hash, caseInventory, cases.map(([, title]) => title)], path);
    assert.deepEqual(source.caseMappings.map(item => [item.sourceLine, item.sourceScenario, item.coreId, item.status]),
      cases.map(([line, sourceTitle, coreTitle]) => [line, sourceTitle, coreTitle, 'mapped']), path);
    assert.ok(group.evidence.includes(`https://github.com/hmcts/ccd-case-ui-toolkit/blob/${revision}/${path}`));
  }

  const ids = expected.flatMap(({ cases }) => cases.map(([, , title]) => ({ projectName: 'chromium', title, file: runner })));
  const titles = ids.map(id => id.title);
  const orderedIds = contracts => [...contracts].sort((left, right) => left.title.localeCompare(right.title));
  assert.equal(group.core.length, 5);
  assert.ok(group.core.every(contract => contract.lane === 'editorDrivers'));
  assert.deepEqual(orderedIds(group.core.map(contract => contract.id)), orderedIds(ids));
  assert.deepEqual(orderedIds(inventory.editorDrivers.required.filter(id => titles.includes(id.title))), orderedIds(ids));
  const feature = mapping.features.find(item => item.feature === 'WaysToPay and Payment History HTTP response rendering');
  assert.deepEqual(orderedIds(feature?.contracts.editorDrivers ?? []), orderedIds(ids));

  assert.ok(group.gaps.some(gap => /deployed consumer routes, authorization and provider wiring/.test(gap)));
  assert.ok(group.gaps.some(gap => /CCPay 6[.]5[.]28-v6/.test(gap) && /Angular 22/.test(gap) && /6[.]4/.test(gap)));
  assert.equal(group.owner.acceptance, 'pending');
  assert.equal(group.consumerAcceptance, 'pending');
});

test('Toolkit launcher maps permitted payment composition and denied-role behavior', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const requiredSpecs = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const path = 'playwright_tests/tests/launcher-mini-apps.spec.ts';
  const revision = 'b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc';
  const sourceHash = '4b9608766657a23fd28c4f689881f5e3f0a8f98948077d904b59f7c11e4fc27e';
  const caseInventory = { active: 6, skipped: 0 };
  const roleIds = ['a missing profile', 'missing roles', 'empty roles']
    .map(scenario => `Toolkit WaysToPay role gating does not mount CCPay or request payment data for '${scenario}'`);
  const allowed = {
    projectName: 'chromium',
    title: 'renders permitted WaysToPay with empty refunds and unsupported launcher through CCD field readers',
    file: 'tests/editor/runner.spec.mjs'
  };
  const group = ledger.groups.find(item => item.id === 'toolkit-launcher-ways-to-pay-role-gating');
  const record = ledger.sources.toolkit.testFiles.find(item => item.path === path);
  const source = group?.legacy.find(item => item.path === path);
  const feature = mapping.features.find(item => item.feature === 'WaysToPay role gating');

  assert.deepEqual([record?.disposition, record?.sourceSpecSha256, record?.caseInventory],
    ['partial', sourceHash, caseInventory]);
  assert.deepEqual([source?.runner, source?.sourceSpecSha256, source?.caseInventory],
    [`Pinned Toolkit Playwright source at ${revision}`, sourceHash, caseInventory]);
  assert.deepEqual(source?.caseMappings.map(item => [item.sourceLine, item.sourceScenario, item.status, item.coreIds]), [
    [84, 'passes the authenticated consumer contract to payments and keeps bad launchers explicit', 'mapped', [allowed.title]],
    [95, 'does not initialise WaysToPay when the consumer has no payment roles', 'mapped', roleIds]
  ]);
  assert.match(source?.caseMappings[1].note ?? '', /null LOGGEDINUSERROLES.*indexOf/);
  assert.match(source?.caseMappings[1].note ?? '', /before the child and request assertions/);

  assert.deepEqual(group?.core, [
    ...roleIds.map(id => ({ lane: 'editorUnit', id })),
    { lane: 'editorDrivers', id: allowed }
  ]);
  assert.ok(inventory.editorDrivers.required.some(({ projectName, title, file }) =>
    projectName === allowed.projectName && title === allowed.title && file === allowed.file));
  assert.deepEqual(feature?.contracts.editorUnit, roleIds);
  assert.deepEqual(feature?.contracts.editorDrivers, [allowed]);
  for (const id of roleIds) {
    assert.equal(inventory.editorUnit.required.filter(required => required === id).length, 1, id);
    assert.equal(requiredSpecs.filter(required => required === id).length, 1, id);
  }
  assert.ok(group?.gaps.some(gap => /combined launcher and history scenario has a separate composed browser contract/.test(gap)));
  const combined = ledger.groups.find(item => item.id === 'toolkit-combined-launcher-and-history');
  const combinedSource = combined?.legacy.find(item => item.path === path);
  assert.deepEqual([combinedSource?.runner, combinedSource?.sourceSpecSha256, combinedSource?.caseInventory], [
    'Pinned Toolkit Playwright source at befe384f55ac08123c3f81fe30cbdabc784fe0f0', sourceHash, caseInventory
  ]);
  assert.deepEqual(combinedSource?.caseMappings.map(({ sourceScenario, sourceLine, status }) => [sourceScenario, sourceLine, status]), [
    ['renders launcher data and supports history interaction', 70, 'mapped']
  ]);
  const combinedDriver = {
    projectName: 'chromium',
    title: 'Toolkit launcher displays flags, opens query details and selects case history on one page',
    file: 'tests/editor/runner.spec.mjs'
  };
  const combinedFeature = mapping.features.find(item => item.feature === 'Toolkit launcher and history composition');
  assert.deepEqual(combined?.core, [{ lane: 'editorDrivers', id: combinedDriver }]);
  assert.deepEqual(combinedSource?.caseMappings[0].coreIds, [combinedDriver.title]);
  assert.deepEqual(combinedFeature?.contracts.editorDrivers, [combinedDriver]);
  assert.deepEqual(combinedFeature?.source, {
    repository: 'hmcts/ccd-case-ui-toolkit',
    revision: 'befe384f55ac08123c3f81fe30cbdabc784fe0f0',
    path,
    sha256: sourceHash
  });
  assert.deepEqual(inventory.editorDrivers.required.filter(({ title }) => title === combinedDriver.title), [combinedDriver]);
  assert.ok(combined?.gaps.some(gap => /deployed consumer wiring/.test(gap)));
  assert.equal(combined?.consumerAcceptance, 'pending');
  assert.equal(group.owner.acceptance, 'pending');
  assert.equal(group.consumerAcceptance, 'pending');
});

test('Toolkit collection writer maps permission journeys and leaves native-only gaps explicit', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'toolkit-collection-writer-permissions-and-retention');
  const expected = [
    ['playwright_tests/tests/collection-field.negative.spec.ts', 'f2acebf16a9c64b6ae082941e473f547a148d927b1a8a27e5133005da9bfdc25', 3],
    ['playwright_tests/tests/collection-field.positive.spec.ts', '0efe5b5de3047358c8099d58246bf78b4a7042e8175de1eebb6b89256517b4fd', 4],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/collection/collection-create-checker.service.spec.ts', 'd77aa8b6580b46e15e7bab7992a735778f20781afed0ad9695b961a632bd3ce1', 1],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/collection/write-collection-field.component.spec.ts', '6dce9746af1e51eccc01da7e7a0e650158f3b72b02bc3fe09adb99c4e1c667d3', 26]
  ];
  for (const [path, hash, active] of expected) {
    const sourcePath = String(path);
    const record = ledger.sources.toolkit.testFiles.find(item => item.path === path);
    const source = group?.legacy.find(item => item.path === path);
    assert.equal(record?.sourceSpecSha256, hash, sourcePath);
    assert.deepEqual(record?.caseInventory, { active, skipped: 0 }, sourcePath);
    assert.equal(source?.sourceSpecSha256, hash, sourcePath);
    assert.deepEqual(source?.caseInventory, { active, skipped: 0 }, sourcePath);
  }
  assert.equal(ledger.sources.toolkit.testFiles.find(item => item.path === expected[3][0])?.disposition, 'mapped');
  const writer = group?.legacy.find(item => item.path === expected[3][0]);
  assert.equal(writer?.scenarioMappings?.length, 26);
  assert.deepEqual(writer?.scenarioMappings.map(item => item.sourceLine), [153, 159, 169, 177, 189, 197, 217, 235, 245, 255, 261, 279, 303, 323, 337, 346, 368, 389, 484, 490, 496, 502, 597, 683, 791, 890]);
  const mappingAt = line => writer?.scenarioMappings.find(item => item.sourceLine === line);
  assert.equal(mappingAt(245)?.disposition, 'mapped', 'bottom Add does not scroll');
  assert.equal(mappingAt(235)?.disposition, 'mapped', 'missing scroll target is guarded');
  assert.equal(mappingAt(337)?.disposition, 'partial', 'pinned setup exercises null only, not undefined');
  assert.equal(mappingAt(346)?.disposition, 'mapped', 'radio is skipped when selecting focus target');
  assert.equal(mappingAt(368)?.disposition, 'mapped', 'first non-input form control receives focus');
  assert.equal(mappingAt(389)?.disposition, 'mapped', 'empty focus query does not throw');
  const sourceContractIds = [
    'Collection writer Toolkit source contracts assigns unique initial row UIDs and uses each UID as the trackBy identity',
    'Collection writer Toolkit source contracts creates the source-shaped child CaseField when adding a simple collection row',
    'Collection writer Toolkit source contracts scrolls a top-added row to its rendered ID with smooth behavior under Core’s documented row-ID convention'
  ];
  assert.equal(mappingAt(189)?.disposition, 'mapped', 'initial UIDs and trackBy identity are directly asserted');
  assert.equal(mappingAt(197)?.disposition, 'mapped', 'added child CaseField metadata is directly asserted');
  assert.equal(mappingAt(217)?.disposition, 'partial', 'Core rendered scroll target ID differs from the source ID');
  assert.match(mappingAt(217)?.rationale ?? '', /documented Core row-ID convention in docs\/migration-reference\.md:426/);
  assert.ok(sourceContractIds.every(id => group?.core.some(item => item.lane === 'editorUnit' && item.id === id)));
  const requiredSpecs = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  assert.ok(sourceContractIds.every(id => inventory.editorUnit.required.includes(id) && requiredSpecs.includes(id)));
  const collectionFeature = mapping.features.find(item => item.feature === 'Case editor: fields and forms');
  assert.ok(sourceContractIds.every(id => collectionFeature?.contracts.editorUnit.includes(id)));
  assert.equal(mappingAt(597)?.disposition, 'mapped', 'profile change makes rows readonly without update access');
  assert.ok(writer?.scenarioMappings.some(item => item.sourceLine === 502 && item.sourceCase === 'should render a row with a write field for each items'));
  assert.ok(writer?.scenarioMappings.some(item => item.sourceLine === 890 && item.sourceCase === 'should add dynamic item to collection when add button is clicked'));
  const coreKeys = group?.core.map(contract => `${contract.lane}:${JSON.stringify(contract.id)}`) ?? [];
  assert.equal(new Set(coreKeys).size, coreKeys.length, 'Core contract references are unique by lane and ID');
  assert.ok(group?.gaps.some(gap => /undefined initial value/.test(gap)));
  assert.ok(!group?.gaps.some(gap => /bottom-add scroll|focus target priority|update-right READONLY/.test(gap)));
  assert.ok(group?.gaps.some(gap => /consumer application integration/.test(gap)));
});

test('Toolkit case-flag source inventory matches its pinned group evidence', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const expected = [
    ['toolkit-case-flag-summary-presentation', 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/case-flag/components/case-flag-summary-list/case-flag-summary-list.component.spec.ts', 39, 'f24ad8c1ae30467bda70db5ca3e7d3a4cf1fbb871ecf2299a2c2544384cba9f3'],
    ['toolkit-case-flag-localized-labels', 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/case-flag/pipes/flag-field-display.pipe.spec.ts', 3, '7cdde13d59e09c4a1fecb2ca261ea395f5736d5ae0dc73755297c6422a447660'],
    ['toolkit-case-flag-localized-labels', 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/case-flag/pipes/language-interpreter-display.pipe.spec.ts', 3, 'e52c75e5975ba1f4c9fabc88121c76158f5ed1b2482ab0184f9a41311c886af3'],
    ['toolkit-case-flag-localized-labels', 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/case-flag/pipes/manage-case-flags-label-display.pipe.spec.ts', 15, 'd1733e37e6ce5fd3869b42cd4a93dcb550769da4748fe6eb680d6f1425c57991'],
    ['toolkit-case-flag-localized-labels', 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/case-flag/pipes/update-flag-title-display.pipe.spec.ts', 6, 'da70becf94ef1eeea613486a03a72f3856d575180bbeae4743fd470c5655c815']
  ];

  for (const [groupId, path, active, sourceSpecSha256] of expected) {
    const record = ledger.sources.toolkit.testFiles.find(item => item.path === path);
    const legacy = ledger.groups.find(item => item.id === groupId)?.legacy.find(item => item.path === path);
    assert.equal(record?.sourceSpecSha256, sourceSpecSha256, String(path));
    assert.deepEqual(record?.caseInventory, { active, skipped: 0 }, String(path));
    assert.equal(legacy?.sourceSpecSha256, record?.sourceSpecSha256, String(path));
    assert.deepEqual(legacy?.caseInventory, record?.caseInventory, String(path));
  }
});

test('Toolkit localized manage-flag labels map every source case to required rendered evidence', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const required = new Set(JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8')));
  const source = ledger.groups.find(item => item.id === 'toolkit-case-flag-localized-labels')?.legacy
    .find(item => item.path.endsWith('manage-case-flags-label-display.pipe.spec.ts'));
  assert.equal(source?.sourceSpecSha256, 'd1733e37e6ce5fd3869b42cd4a93dcb550769da4748fe6eb680d6f1425c57991');
  assert.deepEqual(source?.caseInventory, { active: 15, skipped: 0 });
  assert.equal(source?.caseMappings.length, 15);
  assert.ok(source.caseMappings.every(item => item.status === 'mapped' && item.coreIds.every(id => required.has(id))));
  assert.equal(source.caseMappings.filter(item => item.coreIds.some(id => id.includes('renders the source '))).length, 8);
});

test('current Toolkit case-flag summary maps exact rendered source contexts and keeps owner-gated journeys open', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const requiredSpecs = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const sourcePath = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/case-flag/components/case-flag-summary-list/case-flag-summary-list.component.spec.ts';
  const revision = 'b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc';
  const hash = 'cad276363319370a8dd4e86ce8c7c192d5ce37e19f690b4d71c99277ef34a41a';
  const id = 'Case flag summary rendered contracts renders only the selected internal v2.1 flag reasons without mutating saved or draft state';
  const sourceManageRows = 'Case flag summary rendered contracts renders the source Manage Case Flags summary rows for a flag with comments';
  const sourceManageV21Rows = 'Case flag summary rendered contracts renders source Manage v2.1 details and saved reason together';
  const sourceWelshRows = 'Case flag summary rendered contracts renders the source Welsh name and subtype with the separate Welsh description row';
  const source = ledger.sources.toolkit;
  const overlay = source.sourceOverlays.find(item => item.revision === revision);
  const records = overlay?.testFiles.filter(item => item.path === sourcePath) ?? [];
  const group = ledger.groups.find(item => item.id === 'toolkit-case-flag-summary-presentation');
  const current = group?.legacy.find(item => item.path === sourcePath && item.runner.includes(revision));
  const cases = current?.caseMappings ?? [];
  const at = line => cases.find(item => item.sourceLine === line);

  assert.equal(records.length, 1);
  assert.deepEqual([records[0].disposition, records[0].sourceSpecSha256, records[0].caseInventory], [
    'mapped', hash, { active: 40, skipped: 0 }
  ]);
  assert.deepEqual([current?.sourceSpecSha256, current?.caseInventory], [hash, records[0].caseInventory]);
  assert.equal(new Set(cases.map(item => item.sourceLine)).size, 40);
  assert.deepEqual(cases.map(item => item.sourceScenario), current?.scenarios);
  assert.equal(cases.filter(item => item.status === 'mapped').length, 40);
  assert.deepEqual(cases.filter(item => item.status === 'partial'), []);
  const savedReason = 'Case flag summary rendered contracts shows the internal v2.1 change reason in Welsh and leaves out an empty reason row';
  const exactActions = 'Case flag summary rendered contracts renders and emits the exact Change actions for create and manage flag versions';
  const added = [
    "Case flag summary rendered contracts renders the saved external Manage reason 'with a saved English comment'",
    "Case flag summary rendered contracts renders the saved external Manage reason 'without Welsh detail rows'",
    'Case flag summary rendered contracts shows five Create v2.1 Change links and reopens the status editor for the saved reason',
    sourceManageRows,
    sourceManageV21Rows,
    sourceWelshRows
  ];
  for (const [line, coreIds] of [
    [190, [
      'Case flag summary migration contract formats English and Welsh flag descriptions with language-specific fallbacks',
      exactActions,
      sourceManageRows
    ]],
    [217, [
      id,
      savedReason,
      'Case flag summary rendered contracts keeps bilingual detail rows internal and shows only the update comment externally',
      sourceManageV21Rows
    ]],
    [351, [
      savedReason,
      'Case flag summary rendered contracts keeps bilingual detail rows internal and shows only the update comment externally',
      sourceWelshRows
    ]]
  ]) assert.deepEqual([at(line)?.status, at(line)?.coreIds], ['mapped', coreIds]);
  for (const line of [251, 274]) assert.deepEqual([at(line)?.status, at(line)?.coreIds], ['mapped', [id, savedReason]]);
  for (const [line, coreId] of [[204, added[0]], [235, savedReason], [320, added[1]], [495, added[2]], [593, exactActions]]) {
    assert.deepEqual([at(line)?.status, at(line)?.coreIds], ['mapped', [coreId]]);
  }
  assert.match(at(593)?.note ?? '', /second link emits FLAG_UPDATE.*cumulative Jasmine/);
  assert.ok(group.gaps.some(gap => /FLAG_STATUS.*FLAG_UPDATE.*acceptance/.test(gap)));
  assert.ok(group.gaps.some(gap => /Welsh reason display in Create.*owner-gated/.test(gap)));
  assert.deepEqual([at(522)?.status, at(522)?.coreIds], ['mapped', [
    'Case flag summary rendered contracts renders and emits the exact Change actions for create and manage flag versions'
  ]]);
  assert.ok(cases.every(item => item.coreIds.every(coreId =>
    group.core.some(contract => contract.lane === 'editorUnit' && contract.id === coreId) &&
    inventory.editorUnit.required.includes(coreId))));
  const feature = mapping.features.find(item => item.feature === 'Case editor: flags and language');
  for (const coreId of [id, ...added]) {
    assert.equal(requiredSpecs.filter(item => item === coreId).length, 1);
    assert.equal(feature?.contracts.editorUnit.filter(item => item === coreId).length, 1);
  }
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('Toolkit HTTP and notifier crosswalks retain exact pinned source receipts and active counts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const expected = [
    ['toolkit-http-service-method-matrix', 'projects/ccd-case-ui-toolkit/src/lib/shared/services/http/http.service.spec.ts', 28, '507b6ba4044f848ae1f0278e46022a8fb30ae2a9639b94d1ab72f3e3daadca40'],
    ['toolkit-http-error-service-recovery-crosswalk', 'projects/ccd-case-ui-toolkit/src/lib/shared/services/http/http-error.service.spec.ts', 8, 'd85b957bc40115007ed601e3e76267001177025a5013ef966a5618d149cf3274'],
    ['toolkit-error-notifier-forwarding-crosswalk', 'projects/ccd-case-ui-toolkit/src/lib/shared/services/error/error-notifier.service.spec.ts', 1, '42871b6ec0d0a0daf870bb3e555ad746102bc4f9b94656f0647c1bd805062117']
  ];

  for (const [id, path, active, sourceSpecSha256] of expected) {
    const record = ledger.sources.toolkit.testFiles.find(item => item.path === path);
    const group = ledger.groups.find(item => item.id === id);
    assert.equal(record?.disposition, 'mapped', `${path}: source inventory disposition`);
    assert.equal(group?.legacy[0]?.path, path);
    assert.deepEqual(group?.legacy[0]?.caseInventory, { active, skipped: 0 });
    assert.equal(group?.legacy[0]?.sourceSpecSha256, sourceSpecSha256);
    assert.ok(group?.core.length, `${id}: Core evidence links`);
    assert.ok(group?.gaps.length, `${id}: scope limitations remain explicit`);
  }
});

test('Toolkit field display pipe crosswalk maps every active source scenario to a required Core contract', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const contracts = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const requiredSpecs = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const featureMap = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  const suites = [
    {
      role: 'FieldLabelPipe',
      path: 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/utils/field-label.pipe.spec.ts',
      hash: 'a509b3cd279053aa6f140b830683b5f3377b7e15d2447010187a2b9078f83627',
      scenarios: [
        'should return empty string for null values',
        'should return empty string for undefined label',
        'should return label for undefined display_context',
        'should add OPTIONAL label if display_context field is OPTIONAL',
        'should return label if display_context field is NOT OPTIONAL',
        'should return translated label for non-translated field',
        'should return original label for already translated field',
        'should handle null display_context gracefully',
        'should handle empty display_context gracefully',
        'should handle undefined display_context gracefully'
      ]
    },
    {
      role: 'IsCompoundPipe',
      path: 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/utils/is-compound.pipe.spec.ts',
      hash: '96e5de2c5a58412b28b5261d46a6f30642bef6206fbe1beaec9aa4ec584ccfb0',
      scenarios: [
        'should identify null field as NOT compound',
        'should identify undefined field_type as NOT compound',
        'should identify undefined field_type.type as NOT compound',
        'should identify Text field as NOT compound',
        'should identify Complex field as compound',
        'should identify Label fields as compound',
        'should identify AddressGlobal fields as compound',
        'should identify Complex fields and CaseLink id as NOT compound',
        'should identify Complex fields and JudicialUser as NOT compound'
      ]
    },
    {
      role: 'EnumDisplayDescriptionPipe',
      path: 'projects/ccd-case-ui-toolkit/src/lib/shared/pipes/generic/enum-display-description/enum-display-description.pipe.spec.ts',
      hash: '7d9104845edb85c57ee2d5e00c0d2cd9a043da343ad2c6cb90bf2e3e1d6defd9',
      scenarios: ['create an instance', 'should transform enum to array of descriptions']
    }
  ];
  const group = ledger.groups.find(item => item.id === 'toolkit-field-display-pipes-parity');
  const coreIds = suites.flatMap(suite => suite.scenarios.map(scenario =>
    `Toolkit field display pipe parity ${suite.role} ${scenario}`
  ));

  assert.equal(ledger.sources.toolkit.revision, '64356ad3baa57f6dbb5b40bd946eda80317e2f8a');
  for (const suite of suites) {
    const source = ledger.sources.toolkit.testFiles.find(item => item.path === suite.path);
    const legacy = group?.legacy.find(item => item.path === suite.path);
    assert.equal(source?.disposition, 'mapped');
    assert.equal(source?.sourceSpecSha256, suite.hash);
    assert.deepEqual(source?.caseInventory, { active: suite.scenarios.length, skipped: 0 });
    assert.deepEqual(source?.scenarios, suite.scenarios);
    assert.equal(legacy?.sourceSpecSha256, suite.hash);
    assert.deepEqual(legacy?.caseInventory, { active: suite.scenarios.length, skipped: 0 });
    assert.deepEqual(legacy?.caseMappings.map(item => item.sourceScenario), suite.scenarios);
    assert.ok(legacy?.caseMappings.every(item => item.status === 'mapped' && item.coreIds.length === 1));
  }
  assert.deepEqual(group?.core.map(item => item.id), coreIds);
  assert.ok(coreIds.every(id => contracts.editorUnit.required.includes(id) && requiredSpecs.includes(id)));
  const feature = featureMap.features.find(item => item.feature === 'Toolkit field display pipes');
  assert.deepEqual(feature?.contracts.editorUnit, coreIds);
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('Toolkit mixed identity controls maps each pinned source case to the one required Editor contract', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const requiredSpecs = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const path = 'playwright_tests/tests/identity-controls.positive.spec.ts';
  const hash = 'a8e539aa756d53059ec1ae255c4501d57f073c14b9bfb92deaeac979b610b83b';
  const id = 'Toolkit identity controls public composition edits and clears an optional note while retaining the read-only identity controls';
  const toolkit = ledger.sources.toolkit;
  const source = toolkit.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'toolkit-identity-controls-composition');
  const legacy = group?.legacy.find(item => item.path === path);
  const cases = [
    ['renders read-only identity controls and keeps mixed form editable', 5, 'mapped', [id]],
    ['clears an optional editable value without changing the read-only case link', 17, 'mapped', [id]]
  ];

  assert.equal(toolkit.revision, '64356ad3baa57f6dbb5b40bd946eda80317e2f8a');
  assert.match(legacy?.runner ?? '', /1323f52f622aa8ca2f3af9adef120edf8124d089/);
  assert.deepEqual([source?.disposition, source?.sourceSpecSha256, source?.caseInventory],
    ['mapped', hash, { active: 2, skipped: 0 }]);
  assert.deepEqual([legacy?.sourceSpecSha256, legacy?.caseInventory, legacy?.scenarios],
    [hash, source.caseInventory, cases.map(([title]) => title)]);
  assert.deepEqual(legacy?.caseMappings.map(item => [item.sourceScenario, item.sourceLine, item.status, item.coreIds]), cases);
  assert.deepEqual(group?.core, [{ lane: 'editorUnit', id }]);
  const feature = mapping.features.find(item => item.feature === 'Case editor: fields and forms');
  assert.ok(inventory.editorUnit.required.includes(id) && requiredSpecs.includes(id) && feature?.contracts.editorUnit.includes(id));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('Toolkit CaseLink reader crosswalk maps all four pinned source scenarios to Core component contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const contracts = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const requiredSpecs = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const featureMap = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  const sourcePath = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/case-link/read-case-link-field.component.spec.ts';
  const sourceHash = '4cc746867d565e15179c2a707c3b409931a08715588fe430a1efed75bed6701e';
  const scenarios = [
    'render provided reference as link',
    'render undefined value as empty string',
    'render null value as empty string',
    'should register readonly case field value with form group'
  ];
  const coreIds = scenarios.map(scenario => `Toolkit ReadCaseLinkFieldComponent parity ${scenario}`);
  const source = ledger.sources.toolkit.testFiles.find(item => item.path === sourcePath);
  const group = ledger.groups.find(item => item.id === 'toolkit-read-case-link-parity');
  const legacy = group?.legacy.find(item => item.path === sourcePath);

  assert.equal(ledger.sources.toolkit.revision, '64356ad3baa57f6dbb5b40bd946eda80317e2f8a');
  assert.equal(source?.disposition, 'mapped');
  assert.equal(source?.sourceSpecSha256, sourceHash);
  assert.deepEqual(source?.caseInventory, { active: 4, skipped: 0 });
  assert.deepEqual(source?.scenarios, scenarios);
  assert.equal(legacy?.sourceSpecSha256, sourceHash);
  assert.deepEqual(legacy?.caseInventory, { active: 4, skipped: 0 });
  assert.deepEqual(legacy?.caseMappings.map(item => item.sourceScenario), scenarios);
  assert.ok(legacy?.caseMappings.every((item, index) => item.status === 'mapped' && item.coreIds.length === 1 && item.coreIds[0] === coreIds[index]));
  assert.deepEqual(group?.core.map(item => item.id), coreIds);
  assert.ok(coreIds.every(id => contracts.editorUnit.required.includes(id) && requiredSpecs.includes(id)));
  const feature = featureMap.features.find(item => item.feature === 'Toolkit CaseLink reader');
  assert.deepEqual(feature?.contracts.editorUnit, coreIds);
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('Toolkit Date reader crosswalk maps all five pinned source scenarios to Core component contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const contracts = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const requiredSpecs = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const featureMap = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  const sourcePath = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/date/read-date-field.component.spec.ts';
  const sourceHash = '0e1e19da5c7991646a335d14a2a0edb09aae9c0561079d699a024d7b347e6c66';
  const scenarios = [
    "should render output with date pipe formatting",
    "should render empty string value as empty string",
    "should render undefined value as empty string",
    "should render null value as empty string",
    "should register readonly case field value with form group"
  ];
  const coreIds = scenarios.map(scenario => `Toolkit ReadDateFieldComponent parity ${scenario}`);
  const source = ledger.sources.toolkit.testFiles.find(item => item.path === sourcePath);
  const group = ledger.groups.find(item => item.id === 'toolkit-read-date-field-parity');
  const legacy = group?.legacy.find(item => item.path === sourcePath);

  assert.equal(ledger.sources.toolkit.revision, '64356ad3baa57f6dbb5b40bd946eda80317e2f8a');
  assert.equal(source?.disposition, 'mapped');
  assert.equal(source?.sourceSpecSha256, sourceHash);
  assert.deepEqual(source?.caseInventory, { active: 5, skipped: 0 });
  assert.deepEqual(source?.scenarios, scenarios);
  assert.equal(legacy?.sourceSpecSha256, sourceHash);
  assert.deepEqual(legacy?.caseInventory, { active: 5, skipped: 0 });
  assert.deepEqual(legacy?.caseMappings.map(item => item.sourceScenario), scenarios);
  assert.ok(legacy?.caseMappings.every((item, index) => item.status === 'mapped' && item.coreIds.length === 1 && item.coreIds[0] === coreIds[index]));
  assert.deepEqual(group?.core.map(item => item.id), [...coreIds,
    'ReadDateField Toolkit timezone portability keeps the rendered UTC wall time stable across browser timezones']);
  assert.ok(coreIds.every(id => contracts.editorUnit.required.includes(id) && requiredSpecs.includes(id)));
  const feature = featureMap.features.find(item => item.feature === 'Toolkit Date reader');
  assert.deepEqual(feature?.contracts.editorUnit, [...coreIds,
    'ReadDateField Toolkit timezone portability keeps the rendered UTC wall time stable across browser timezones']);
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('Toolkit CasesService and CaseNotifier inventories pin every source title, skip and direct Core mapping', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const contracts = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const requiredSpecs = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const casesPath = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/case-editor/services/cases.service.spec.ts';
  const notifierPath = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/case-editor/services/case.notifier.spec.ts';
  const expected = [
    {
      groupId: 'toolkit-cases-service-parity',
      path: casesPath,
      hash: '043919037ed9d1b572450544af5419a9f7d647db09c8b0d9343fd537d0157aee',
      active: [
        'should use HttpService::get with correct url',
        'should retrieve case from server',
        'should set error when error is thrown',
        'should register loading token when called',
        'should unregister loading token when finished',
        'should retrieve case from server',
        'should set error when error is thrown',
        'should register loading token when called',
        'should unregister loading token when finished',
        'should use HttpService::get with correct url for create case',
        'should use HttpService::get with correct url for create event',
        'should use HttpService::get with correct url for DRAFTS',
        'should retrieve event trigger from server by case id',
        'should retrieve event trigger from server by case type id',
        'should set error when error is thrown',
        'should use HttpService::post with correct url',
        'should create event on server',
        'should set error when error is thrown',
        'should use HttpService::post with correct url',
        'should validate case on server',
        'should set error when error is thrown',
        'should use HttpService::post with correct url',
        'should create case on server',
        'should set error when error is thrown',
        'should use HttpService::get with correct url',
        'should retrieve document list from server',
        'should set error when error is thrown',
        'should make an api call',
        'should throw an error when userInfo not present',
        'should make an api call',
        'should throw an error when userInfo not present',
        'should get court name',
        'should update challenged access request',
        'should update specific access request'
      ],
      skipped: ['should use HttpService::get with correct url'],
      totalMappings: 34,
      mappedMappings: 34,
      partialMappings: 0
    },
    {
      groupId: 'toolkit-case-notifier-refresh-recovery',
      path: notifierPath,
      hash: '0a754a24ebc7a7bc376e131f0194b781998a3ad3b62535b85d044dff8c710e47',
      active: [
        'should be empty when cached case is removed',
        'should be empty when fields are not available',
        'should be empty when other tabs and fields are available',
        'should have basic details when tabs are available',
        'should have Case Name basic details when caseNameHmctsInternal field is available',
        'should have location basic details when caseManagementLocation field is available'
      ],
      skipped: ['should call getCaseV2 on refresh'],
      totalMappings: 6,
      mappedMappings: 6,
      partialMappings: 0
    }
  ];
  for (const sourceExpectation of expected) {
    const group = ledger.groups.find(item => item.id === sourceExpectation.groupId);
    const source = group?.legacy.find(item => item.path === sourceExpectation.path);
    const inventory = ledger.sources.toolkit.testFiles.find(item => item.path === sourceExpectation.path);
    assert.equal(inventory?.disposition, 'mapped', sourceExpectation.path);
    assert.equal(inventory?.sourceSpecSha256, sourceExpectation.hash, sourceExpectation.path);
    assert.deepEqual(inventory?.caseInventory, { active: sourceExpectation.totalMappings, skipped: 1 }, sourceExpectation.path);
    assert.equal(source?.sourceSpecSha256, sourceExpectation.hash, sourceExpectation.path);
    assert.deepEqual(source?.caseInventory, { active: sourceExpectation.totalMappings, skipped: 1 }, sourceExpectation.path);
    assert.deepEqual(source?.scenarios, sourceExpectation.active, `${sourceExpectation.path}: exact active source titles`);
    assert.deepEqual(source?.skippedScenarios, sourceExpectation.skipped, `${sourceExpectation.path}: exact skipped source titles`);
    assert.equal(source?.caseMappings.length, sourceExpectation.totalMappings, sourceExpectation.path);
    assert.deepEqual(source?.caseMappings.map(mapping => mapping.sourceScenario), sourceExpectation.active, `${sourceExpectation.path}: mapping order`);
    let mappedCount = 0;
    let partialCount = 0;
    for (const mapping of source?.caseMappings ?? []) {
      assert.ok(['mapped', 'partial'].includes(mapping.status), `${sourceExpectation.path}: ${mapping.sourceScenario}`);
      if (mapping.status === 'mapped') mappedCount++;
      if (mapping.status === 'partial') {
        partialCount++;
        assert.match(mapping.note, /never pushes caseTab2 into cachedCaseView\.tabs/);
      }
      assert.equal(mapping.coreIds.length, 1, `${sourceExpectation.path}: one directly proven Core contract`);
      const id = mapping.coreIds[0];
      assert.ok(group.core.some(contract => contract.lane === 'editorUnit' && contract.id === id), `${sourceExpectation.path}: missing group contract ${id}`);
      assert.ok(contracts.editorUnit.required.includes(id), `${sourceExpectation.path}: missing required contract ${id}`);
      assert.ok(requiredSpecs.includes(id), `${sourceExpectation.path}: missing registered contract ${id}`);
    }
    assert.equal(mappedCount, sourceExpectation.mappedMappings, `${sourceExpectation.path}: mapped source cases`);
    assert.equal(partialCount, sourceExpectation.partialMappings, `${sourceExpectation.path}: partial source cases`);
  }
  const notifierGroup = ledger.groups.find(item => item.id === 'toolkit-case-notifier-refresh-recovery');
  assert.ok(notifierGroup?.gaps.some(gap => /consuming application integration, package adoption, release approval and human acceptance remain open/.test(gap)));
  const notifierSource = notifierGroup?.legacy.find(item => item.path === notifierPath);
  assert.deepEqual(notifierSource?.caseMappings.map(mapping => mapping.coreIds[0]), [
    'Case notifier migration contract refreshes the cached case and emits its basic fields',
    'Case notifier migration contract leaves basic fields undefined when the case has no fields',
    'Case notifier migration contract leaves basic fields undefined when multiple tabs contain unrelated fields',
    'Case notifier migration contract refreshes the cached case and emits its basic fields',
    'Case notifier migration contract sets case name and a null location when only the case name field exists',
    'Case notifier migration contract sets location and a null case name when only the location field exists'
  ]);
  const casesGroup = ledger.groups.find(item => item.id === 'toolkit-cases-service-parity');
  assert.ok(casesGroup?.gaps.some(gap => /getCaseViewV2 URL assertion/.test(gap)));
  assert.ok(casesGroup?.gaps.some(gap => /Consumer integration, package adoption, release approval and human acceptance remain open/.test(gap)));
  const casesSource = casesGroup?.legacy.find(item => item.path === casesPath);
  assert.deepEqual(casesSource?.caseMappings.slice(9, 12).map(mapping => mapping.coreIds[0]), [
    'Notifier CasesService behavior selects the true ignore-warning event-trigger request for case type with Toolkit headers',
    'Notifier CasesService behavior selects the true ignore-warning event-trigger request for existing case with Toolkit headers',
    'Notifier CasesService behavior selects the true ignore-warning event-trigger request for draft case with Toolkit headers'
  ]);
});

test('Toolkit case-edit-submit evidence includes the new Core contracts and keeps case-level parity open', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'toolkit-case-edit-submit-action-state');
  const expected = [
    ['editorUnit', 'CaseEditSubmitComponent public behavior detects unresolved placeholder text only when a string contains a placeholder'],
    ['editorUnit', 'CaseEditSubmitComponent public behavior passes merged current form and metadata values to the placeholder service'],
    ['editorUnit', 'Case edit submit review and completion contract does not duplicate a flag already present in the current submission'],
    ['editorUnit', 'Case edit submit review and completion contract leaves current flag details unchanged when the initial snapshot has no details'],
    ['editorDrivers', { projectName: 'chromium', title: 'renders the default Submit label when the event has no custom button label', file: 'tests/editor/runner.spec.mjs' }],
    ['editorDrivers', { projectName: 'chromium', title: 'case edit submit renders enabled event notes and submits their values', file: 'tests/editor/runner.spec.mjs' }]
  ];

  assert.deepEqual(group?.legacy[0]?.caseInventory, { active: 55, skipped: 0 });
  assert.deepEqual(group?.legacy[0]?.caseMappings.map(({ sourceScenario, sourceLine, status, coreIds }) => [sourceScenario, sourceLine, status, coreIds]), [
    ['should interpolate triggerText when end_button_label contains a placeholder', 440, 'mapped', ['CaseEditSubmitComponent public behavior passes merged current form and metadata values to the placeholder service']],
    ['should delegate resolvePlaceholders to PlaceholderService', 1356, 'mapped', ['CaseEditSubmitComponent public behavior passes merged current form and metadata values to the placeholder service']]
  ]);
  for (const [lane, id] of expected) {
    assert.ok(group?.core.some(contract => contract.lane === lane && JSON.stringify(contract.id) === JSON.stringify(id)));
  }
  assert.ok(group?.gaps.some(gap => /remaining active source assertions are not individually mapped/.test(gap)));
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

test('Toolkit scalar writer palette maps all pinned active cases to exact Core contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const expected = [
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/money-gbp/write-money-gbp-field.component.spec.ts', '0a755c75427ebdfa1ff996f46362ad9c7f0e753c273d63831be79e1c215a9a23', 6],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/text/write-text-field.component.spec.ts', '18be94747f80e6410152dcf0fb340283a1beef6f3125fb413f14e6ce7eab4312', 6],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/text-area/write-text-area-field.component.spec.ts', 'b8da203172092110d32aa870f649b3d01dfe014d19b5fbc9a487eb597c10347c', 3],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/email/write-email-field.component.spec.ts', 'cad8793c03d46692d65371bf8d5d493e949328e70661d5b62f758632c716a897', 3],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/phone-uk/write-phone-uk-field.component.spec.ts', '2ece58ef724cf4b1b2f8478702ba4fa223b2e95baaa08062945e3051746531bd', 3],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/yes-no/write-yes-no-field.component.spec.ts', '058cd3498682a19f55310ebdf48781a8c96cbc37e83988916acc9de1843f80d2', 3]
  ];
  const group = ledger.groups.find(item => item.id === 'toolkit-scalar-writer-palette-source-parity');
  assert.equal(group?.disposition, 'reuse');
  assert.equal(group?.consumerAcceptance, 'pending');
  assert.equal(group?.core.length, 11);
  let total = 0;
  for (const [path, hash, active] of expected) {
    const record = ledger.sources.toolkit.testFiles.find(item => item.path === path);
    const source = group?.legacy.find(item => item.path === path);
    assert.equal(record?.disposition, 'mapped', String(path));
    assert.equal(record?.sourceSpecSha256, hash, `${path}: pinned source SHA-256`);
    assert.deepEqual(record?.caseInventory, { active, skipped: 0 }, `${path}: active source cases`);
    assert.equal(source?.sourceSpecSha256, hash, `${path}: behavior-group source SHA-256`);
    assert.deepEqual(source?.caseInventory, { active, skipped: 0 }, `${path}: behavior-group case count`);
    assert.deepEqual(source?.caseMappings.map(mapping => mapping.sourceScenario), source?.scenarios);
    assert.equal(source?.caseMappings.length, active, `${path}: case-by-case mappings`);
    assert.equal(new Set(source?.caseMappings.map(mapping => mapping.sourceLine)).size, active, `${path}: unique source assertions`);
    assert.ok(source?.caseMappings.every(mapping => mapping.status === 'mapped' && group.core.some(core => core.id === mapping.coreId)), `${path}: mapped Core contract IDs`);
    total += source?.caseMappings.length ?? 0;
  }
  assert.equal(total, 24, 'all 24 active Toolkit writer cases are accounted for');
  assert.ok(group?.gaps.length === 0, 'no source assertions are left unmapped');
});

test('Toolkit address-document lifecycle crosswalk maps all five active cases and records remaining boundaries', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'toolkit-address-document-lifecycle');
  const expected = [
    {
      path: 'playwright_tests/tests/address-document-lifecycle.positive.spec.ts',
      hash: '0a40d39a3f34d174f1727f9e71f716238296ac5c123315aad0f28e786f02f4ce',
      active: 3,
      scenarios: [
        'dispatches UK and global addresses through the field writer',
        'shows an existing document, replaces it through the writer and reports upload failure',
        'binds the secure document hash with its URLs and filename'
      ]
    },
    {
      path: 'playwright_tests/tests/address-document-lifecycle.negative.spec.ts',
      hash: '92348dbb46f9da444be657adf8aa4c0dfbb78006d72d4105eb52c2c58f7c3c70',
      active: 2,
      scenarios: [
        'reports a parsed secure-document upload error',
        'recovers from invalid and empty postcode results with a valid lookup'
      ]
    }
  ];
  const contractExists = (lane, id) => {
    const required = inventory[lane]?.required ?? [];
    return typeof id === 'string'
      ? required.includes(id)
      : required.some(contract => JSON.stringify(contract) === JSON.stringify(id));
  };

  assert.equal(group?.disposition, 'redesign');
  for (const sourceCase of expected) {
    const record = ledger.sources.toolkit.testFiles.find(item => item.path === sourceCase.path);
    const source = group?.legacy.find(item => item.path === sourceCase.path);
    assert.equal(record?.disposition, 'mapped', sourceCase.path);
    assert.equal(record?.sourceSpecSha256, sourceCase.hash);
    assert.deepEqual(record?.caseInventory, { active: sourceCase.active, skipped: 0 });
    assert.deepEqual(record?.scenarios, sourceCase.scenarios);
    assert.equal(source?.sourceSpecSha256, sourceCase.hash);
    assert.deepEqual(source?.caseInventory, { active: sourceCase.active, skipped: 0 });
    assert.deepEqual(source?.scenarios, sourceCase.scenarios);
    assert.deepEqual(source?.scenarioMappings.map(mapping => mapping.sourceScenario), sourceCase.scenarios);
  }
  const mappedCore = new Map();
  for (const scenario of group.legacy.flatMap(source => source.scenarioMappings)) {
    assert.equal(scenario.status, 'partial');
    for (const contract of scenario.core) {
      assert.ok(contractExists(contract.lane, contract.id));
      mappedCore.set(`${contract.lane}:${JSON.stringify(contract.id)}`, contract);
    }
  }
  assert.deepEqual(
    new Set(group.core.map(contract => `${contract.lane}:${JSON.stringify(contract.id)}`)),
    new Set(mappedCore.keys())
  );
  assert.ok(group.gaps.some(gap => /No delete operation is asserted/.test(gap)));
  assert.ok(group.gaps.some(gap => /do not assert a pending upload cancellation/.test(gap)));
  assert.equal(group.owner.acceptance, 'pending');
  assert.equal(group.consumerAcceptance, 'pending');
});

test('CommonLib lookup browser sources map case-by-case without crossing transport and rendered evidence', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const gate = readFileSync(new URL('./contract-gate.test.mjs', import.meta.url), 'utf8');
  const reporter = readFileSync(new URL('./reporters/required-browser-evidence.test.cjs', import.meta.url), 'utf8');
  const group = ledger.groups.find(item => item.id === 'common-lookup-browser-e2e-crosswalk');
  const expected = [
    {
      path: 'e2e/src/lookups.spec.ts',
      hash: 'c5bf625185cdfa5d3d4ca7b39e699d27d1966ce9142932d42b57d6837e8ef3de',
      cases: [
        'location single — maps the exact request, supports keyboard selection and updates the parent value',
        'location multi — adds two, excludes selected values, removes one and applies the survivor',
        'venue — sends the exact GET, supports pointer selection and updates control and emitted output',
        'work type single — maps the exact POST, supports keyboard selection and updates the parent value',
        'work type multi — adds two, excludes selected values, removes one and applies the survivor',
        'task name — maps the exact POST, filters client-side, supports pointer selection and emits the nested record',
        'location single — new typing clears the old record and replacement is the sole submitted value',
        'work type single — new typing clears the old record and replacement is the sole submitted value',
        'location — native digit keys are rejected while letters and Enter select the exact location',
        'work type — native digit keys are rejected while letters and Enter select the exact work type',
        'location — cached lookup deduplicates matching site names and reuses one service request'
      ],
      count: 11
    },
    {
      path: 'e2e/src/lookups.negative.spec.ts',
      hash: 'f06683fe32a8b067064a0381142522e3e07f147cdfba10ed03a9508570fb15e7',
      cases: [
        'location empty results recover to a new keyboard selection',
        'location HTTP 500 clears stale results without exposing stale options',
        'venue filters selected, duplicate and nameless records, then recovers from empty results',
        'work type empty results recover to a new keyboard selection',
        'task name reuses the session cache without a second request',
        'task name empty client-filtered results recover to a new pointer selection',
        'task name renders parent validation after an empty search without selecting a task',
        'location multi — submission clears unmatched search text while preserving committed values',
        'work type multi — submission clears unmatched search text while preserving committed values'
      ],
      count: 9
    }
  ];

  assert.equal(group?.disposition, 'redesign');
  const groupCoreIds = new Set(group?.core.map(ref => typeof ref.id === 'string' ? ref.id : ref.id.title));
  for (const sourceExpected of expected) {
    const record = ledger.sources.common.testFiles.find(item => item.path === sourceExpected.path);
    const source = group?.legacy.find(item => item.path === sourceExpected.path);
    assert.ok(record, `${sourceExpected.path}: pinned inventory row exists`);
    assert.ok(source, `${sourceExpected.path}: crosswalk source entry exists`);
    assert.equal(record?.disposition, 'mapped');
    assert.equal(record?.sourceSpecSha256, sourceExpected.hash);
    assert.deepEqual(record?.caseInventory, { active: sourceExpected.count, skipped: 0 });
    assert.equal(source?.sourceSpecSha256, sourceExpected.hash);
    assert.deepEqual(source?.caseInventory, { active: sourceExpected.count, skipped: 0 });
    assert.deepEqual(source?.scenarios, sourceExpected.cases);
    assert.deepEqual(source?.caseMappings.map(mapping => mapping.sourceScenario), sourceExpected.cases);
    assert.equal(new Set(source?.caseMappings.map(mapping => mapping.sourceScenario)).size, sourceExpected.count);
    for (const mapping of source.caseMappings) {
      assert.ok(['mapped', 'split-evidence', 'partial', 'owner-gated-divergence'].includes(mapping.status));
      for (const id of mapping.coreIds) assert.ok(groupCoreIds.has(id), `${mapping.sourceScenario}: Core ID is registered in the group`);
    }
  }

  const locationKey = group.legacy[0].caseMappings.find(mapping => mapping.sourceScenario.startsWith('location — native digit keys'));
  assert.equal(locationKey.status, 'split-evidence');
  assert.deepEqual(locationKey.coreIds, [
    'location search accepts punctuation, digits and Welsh characters and supports editing keys',
    'keyboard search presents and selects a location',
    'FindLocation parent clears unmatched draft on submit while retaining committed selection',
    'Work Allocation lookup uses scalar and positional codes with booking context, then clears every location'
  ]);
  assert.equal(locationKey.sourceLine, 166);
  const committedLocationTitle = 'FindLocation parent clears unmatched draft on submit while retaining committed selection';
  const committedLocationContract = group.core.find(contract => contract.lane === 'browser'
    && contract.id.title === committedLocationTitle);
  assert.deepEqual(committedLocationContract?.id, {
    projectName: 'chromium',
    title: committedLocationTitle,
    feature: 'filter-renderers',
    file: 'tests/browser/filter-renderers/filter-renderers.spec.mjs'
  });
  assert.ok(inventory.browser.required.some(testCase => testCase.projectName === 'chromium'
    && testCase.title === committedLocationTitle
    && testCase.file === 'tests/browser/filter-renderers/filter-renderers.spec.mjs'));
  const locationRecovery = group.legacy[1].caseMappings.find(mapping => mapping.sourceScenario === 'location empty results recover to a new keyboard selection');
  const locationFailure = group.legacy[1].caseMappings.find(mapping => mapping.sourceScenario === 'location HTTP 500 clears stale results without exposing stale options');
  assert.equal(locationRecovery.status, 'mapped');
  assert.equal(locationFailure.status, 'mapped');
  assert.ok(locationRecovery.coreIds.includes('location empty results recover to a new keyboard selection'));
  assert.ok(locationFailure.coreIds.includes('location server failure clears stale results'));
  const workTypeEmptyRecovery = group.legacy[1].caseMappings.find(mapping => mapping.sourceScenario === 'work type empty results recover to a new keyboard selection');
  assert.equal(workTypeEmptyRecovery.status, 'mapped');
  assert.ok(workTypeEmptyRecovery.coreIds.includes('work-type empty results recover to a new keyboard selection'));
  const venueRecovery = group.legacy[1].caseMappings.find(mapping => mapping.sourceScenario === 'venue filters selected, duplicate and nameless records, then recovers from empty results');
  assert.equal(venueRecovery.status, 'mapped');
  const venueBrowserTitle = 'venue filters selected, duplicate and nameless results, then recovers after empty results';
  assert.ok(venueRecovery.coreIds.includes(venueBrowserTitle));
  assert.ok(group.core.some(contract => contract.lane === 'browser' && contract.id.title === venueBrowserTitle));
  assert.ok(inventory.browser.required.some(testCase => testCase.projectName === 'chromium' && testCase.title === venueBrowserTitle
    && testCase.file === 'tests/browser/hearing-lookups/hearing-lookups.spec.mjs'));
  const taskCache = group.legacy[1].caseMappings.find(mapping => mapping.sourceScenario === 'task name reuses the session cache without a second request');
  assert.equal(taskCache.status, 'mapped');
  assert.ok(taskCache.coreIds.includes('task name reuses the session cache after reload without another request'));
  assert.ok(inventory.browser.required.some(testCase => testCase.title === 'task name reuses the session cache after reload without another request' && testCase.file === 'tests/browser/task-lookups/task-name-cache.spec.mjs'));
  assert.ok(mapping.features.some(feature => feature.contracts.browser?.some(testCase => testCase.title === 'task name reuses the session cache after reload without another request' && testCase.feature === 'task-lookups')));
  assert.ok(gate.includes('task name reuses the session cache after reload without another request'));
  assert.ok(reporter.includes('task-lookups|task name reuses the session cache after reload without another request'));
  assert.ok(!group.gaps.some(gap => /Core accepts numeric SearchLocation input/.test(gap)));
  assert.ok(group.gaps.some(gap => /allowExtendedInput.*default behavior matches the pinned CommonLib key guard/i.test(gap)));
  assert.ok(!group.gaps.some(gap => /Rendered UI coverage remains incomplete for venue nameless-result and empty-result recovery/i.test(gap)));
  assert.ok(group.gaps.every(gap => !/location empty-to-success|location HTTP 500 stale-result clearing/.test(gap)));

  const newBrowserTitles = [
    'FindWorkType parent adds multiple selections, excludes them from results, removes one and submits the survivor',
    'FindWorkType parent clears unmatched draft on submit while retaining committed selection',
    'FindWorkType single clears on typing and submits only the keyboard replacement',
    'FindTaskName parent selects and emits the exact nested task record',
    'work-type empty results recover to a new keyboard selection'
  ];
  for (const title of newBrowserTitles) {
    assert.ok(inventory.browser.required.some(testCase => testCase.projectName === 'chromium' && testCase.title === title && testCase.file === 'tests/browser/task-lookups/task-lookups.spec.mjs'));
    assert.ok(mapping.features.some(feature => feature.contracts.browser?.some(testCase => testCase.title === title && testCase.feature === 'task-lookups')));
    assert.ok(gate.includes(title));
    assert.ok(reporter.includes(`task-lookups|${title}`));
  }
  const locationBrowserTitles = [
    'location empty results recover to a new keyboard selection',
    'location server failure clears stale results'
  ];
  for (const title of locationBrowserTitles) {
    assert.ok(inventory.browser.required.some(testCase => testCase.projectName === 'chromium' && testCase.title === title && testCase.file === 'tests/browser/search-location/search-location.spec.mjs'));
    assert.ok(mapping.features.some(feature => feature.contracts.browser?.some(testCase => testCase.title === title && testCase.feature === 'search-location')));
    assert.ok(gate.includes(title));
    assert.ok(reporter.includes(`search-location|${title}`));
  }
});

test('Toolkit query-management workflow maps its four pinned cases to rendered Core wrapper journeys', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const sourcePath = 'playwright_tests/tests/query-management-workflow.spec.ts';
  const sourceHash = 'ef4b954b94b43db8214e336cb2614d9bbaf58da3cc95cc96776752ac6456118d';
  const scenarios = [
    'shows a response to internal users and identifies a closed query',
    'withholds the responder identity from external users',
    'does not offer follow-up actions to internal users for a closed query',
    'does not offer follow-up actions to judiciary users'
  ];
  const coreIds = [
    'query management preserves internal response details and blocks follow-up for a closed thread',
    'query management keeps follow-up available to professional users and withholds responder identity',
    'query management hides follow-up from judiciary users'
  ];
  const record = ledger.sources.toolkit.testFiles.find(item => item.path === sourcePath);
  const group = ledger.groups.find(item => item.id === 'toolkit-query-management-workflow-visible-policy');
  const source = group?.legacy.find(item => item.path === sourcePath);

  assert.equal(record?.sourceSpecSha256, sourceHash);
  assert.equal(record?.disposition, 'mapped');
  assert.deepEqual(record?.caseInventory, { active: 4, skipped: 0 });
  assert.deepEqual(record?.scenarios, scenarios);
  assert.equal(source?.sourceSpecSha256, sourceHash);
  assert.deepEqual(source?.caseInventory, { active: 4, skipped: 0 });
  assert.deepEqual(source?.scenarios, scenarios);
  assert.deepEqual(source?.caseMappings.map(mapping => mapping.sourceScenario), scenarios);
  assert.deepEqual(group?.core.map(item => item.id.title), coreIds);
  assert.ok(source?.caseMappings.every(mapping => coreIds.includes(mapping.coreId) && mapping.status === 'mapped'));
  assert.ok(coreIds.every(title => inventory.browser.required.some(item => item.title === title)));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
  assert.ok(group?.gaps.some(gap => /'Responded'.*'Evidence received'/.test(gap)));
  assert.ok(group?.gaps.some(gap => /synthetic roles, query messages, and CaseNotifier data/.test(gap)));
});

test('Toolkit media viewer source records the rendered PDF evidence and annotation boundary', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const path = 'playwright_tests/tests/case-file-media.positive.spec.ts';
  const hash = 'f64adcfb68f016923368ca5bd60f2f1fef859c4301a0725bfe08f84f106f0307';
  const group = ledger.groups.find(item => item.id === 'toolkit-case-file-view-field-parity');
  const legacy = group?.legacy.find(item => item.path === path);
  const source = ledger.sources.toolkit.testFiles.find(item => item.path === path);
  const title = 'opens a selected PDF in the media viewer and exposes its document actions';
  const scenario = 'opens a document in the media viewer and exposes document actions';
  const core = { projectName: 'chromium', title, file: 'tests/editor/case-file-media.spec.mjs' };
  assert.deepEqual([source?.disposition, source?.sourceSpecSha256, source?.caseInventory],
    ['mapped', hash, { active: 1, skipped: 0 }]);
  assert.deepEqual([legacy?.sourceSpecSha256, legacy?.caseInventory, legacy?.scenarios],
    [hash, source.caseInventory, [scenario]]);
  assert.deepEqual(legacy?.caseMappings.map(item => [item.sourceScenario, item.sourceLine, item.status, item.coreId]),
    [[scenario, 10, 'mapped', title]]);
  assert.ok(group?.core.some(item => item.lane === 'editorDrivers' && item.id.title === title));
  assert.ok(inventory.editorDrivers.required.some(item => item.projectName === core.projectName
    && item.title === core.title && item.file === core.file));
  assert.ok(mapping.features.find(item => item.feature === 'Case editor: migrated case-file folders')
    ?.contracts.editorDrivers.some(item => item.title === title));
  assert.match(legacy.caseMappings[0].note, /neither asserts annotation requests or interaction/);
  assert.equal(group.owner.acceptance, 'pending');
  assert.equal(group.consumerAcceptance, 'pending');
});

test('Toolkit workflow case inventory maps query and linked-case browser outcomes', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'toolkit-query-read-sort-and-followup-workflows');
  /** @type {Array<[string, string, number]>} */
  const expected = [
    ['positive', 'f99e693e56e357c8ac16f453982b5ab603a0efdb6133a77230224c60bd5b3046', 3],
    ['negative', 'ff61424d085e490ecb5aa896647148f1087d3b4858ec764bb73edf91f2c03fc0', 4]
  ];
  for (const [mode, hash, active] of expected) {
    const path = `playwright_tests/tests/workflow-contract.${mode}.spec.ts`;
    const source = group?.legacy.find(item => item.path === path);
    const inventoryRow = ledger.sources.toolkit.testFiles.find(item => item.path === path);
    assert.deepEqual([inventoryRow?.disposition, inventoryRow?.sourceSpecSha256, inventoryRow?.caseInventory],
      ['mapped', hash, { active, skipped: 0 }]);
    assert.deepEqual(source?.caseInventory, inventoryRow.caseInventory);
    assert.deepEqual(source?.caseMappings.map(item => item.sourceScenario), inventoryRow.scenarios);
    assert.equal(source?.caseMappings.filter(item => item.status === 'mapped').length, active);
    assert.ok(source?.caseMappings.every(item => group?.core.some(core => core.id.title === item.coreId)));
  }
  const linkedCases = [
    ['incoming links can be hidden and reopened without losing their case destination', 32, 'linked-case reader renders outgoing cases and reveals incoming cases on request'],
    ['empty linked case collections show None without a disclosure action', 16, 'linked-case reader renders empty rows for both tables'],
    ['linked-from service failure reports unavailable information instead of an empty result', 24, 'linked-case browser reports an incoming lookup failure without failing the outgoing table'],
  ];
  const linkedFeature = mapping.features.find(item => item.feature === 'Case editor: linked cases');
  for (const [scenario, line, title] of linkedCases) {
    const linked = group?.legacy.flatMap(item => item.caseMappings).find(item => item.sourceScenario === scenario);
    assert.deepEqual([linked?.sourceLine, linked?.status, linked?.coreId], [line, 'mapped', title]);
    assert.ok(linkedFeature?.contracts.editorDrivers.some(item => item.title === title));
  }
  assert.deepEqual(group?.core.map(item => item.lane), [
    'browser', 'browser', 'browser', 'browser', 'editorDrivers', 'editorDrivers', 'editorDrivers'
  ]);
  for (const { lane, id } of group.core) {
    const required = lane === 'browser' ? inventory.browser.required : inventory.editorDrivers.required;
    assert.ok(required.some(item => item.projectName === id.projectName && item.title === id.title && item.file === id.file));
  }
  assert.equal(group.owner.acceptance, 'pending');
  assert.equal(group.consumerAcceptance, 'pending');
});

test('Toolkit complex field crosswalk retains all pinned assertions and links only required tests', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'toolkit-complex-field-render-and-filter-parity');
  const registered = new Set(inventory.editorUnit.required);
  const linked = new Set(group.core.map(item => item.id));
  assert.equal(group.legacy.length, 7);
  const counts = { mapped: 0, partial: 0, unmapped: 0 };
  const toolkit = ledger.sources.toolkit;
  const currentFilterPath = 'projects/ccd-case-ui-toolkit/src/lib/shared/pipes/complex/ccd-read-fields-filter.pipe.spec.ts';
  const currentFilterOverlay = toolkit.sourceOverlays.find(item => item.revision === 'aa05ad3776c691e94d4665b425302c17fb9fb160');

  for (const source of group.legacy) {
    const rows = source.path === currentFilterPath ? currentFilterOverlay.testFiles : toolkit.testFiles;
    const row = rows.find(item => item.path === source.path);
    assert.equal(row.sourceSpecSha256, source.sourceSpecSha256);
    assert.deepEqual(row.caseInventory, source.caseInventory);
    assert.equal(source.caseMappings.length, source.caseInventory.active);
    assert.deepEqual(source.scenarios, source.caseMappings.map(item => item.sourceScenario));
    for (const item of source.caseMappings) {
      assert.ok(Object.hasOwn(counts, item.status));
      counts[item.status]++;
      assert.equal(item.coreIds.length === 0, item.status === 'unmapped');
      assert.ok(item.coreIds.every(id => linked.has(id) && registered.has(id)), item.sourceScenario);
    }
  }
  const newlyMapped = [
    ['hides the parent if children are not defined', 'Read field filtering migration contract Core read field pipe omits a nested complex parent when its visible children are empty'],
    ['should render the legal adviser label alongside a nested StaffUser value', 'Complex field form binding renders the configured legal adviser label with a nested StaffUser value'],
    ['should interpolate child field labels from top-level form values', 'Complex field form binding interpolates dotted child labels from the top-level form in the complex table'],
    ['should show child fields based on show conditions', 'Complex field form binding shows complex date children using their parent scoped show conditions'],
    ['should not filter out the label', 'CYA label filtering keeps a root Label field while filtering Label children from complex values'],
    ['should return fields with embedded value as is', 'Read field filtering migration contract keeps embedded false and zero while discarding empty field values'],
    ['should return fields with external value as fields with embedded value', 'Read field filtering migration contract hydrates external false and zero without overwriting embedded values'],
    ['should NOT filter out Complex, even though Complex value itself is undefined but children have values', 'Read field filtering migration contract keeps nested populated data in the general field filter'],
    ['should deal with Array based values', 'Read field filtering migration contract reads the selected collection entry without using a neighbouring entry'],
    ['should omit child fields with empty values (source line 240)', 'Complex field form binding renders ordered raw field labels and values and omits empty fields'],
    ['should render one field read component per child field (source line 307)', 'Complex field form binding renders ordered raw field labels and values and omits empty fields'],
    ['should return blank array if we sent blank array for complex field type', 'Read field filtering migration contract Core read field pipe returns no fields for an explicitly empty child metadata list'],
    ['retains Label fields with a label when keepEmpty is true', 'Read field filtering migration contract Core read field pipe retains a labelled empty Label child when keepEmpty is requested'],
    ['should NOT filter out Complex which has a great-grand-child with value', 'Read field filtering migration contract Editor field filter retains a Complex with an externally populated great-grandchild'],
    ['should omit child fields with empty values (source line 392)', 'Complex field form binding renders populated parent-owned raw children and omits a child with no parent value'],
    ['should remove dynamic list field if its value is null', 'Read field filtering migration contract omits a null dynamic-list selection in source-shaped hearing and metadata context'],
    ['should replace field interpolation and return actual value (source line 62)', 'Case title migration contract resolves disabled form values and falls back to case fields'],
    ['should replace field interpolation and return actual value (source line 67)', 'Case title migration contract resolves disabled form values and falls back to case fields']
  ];
  for (const [sourceScenario, coreId] of newlyMapped) {
    const mapping = group.legacy.flatMap(source => source.caseMappings).find(item => item.sourceScenario === sourceScenario);
    assert.equal(mapping?.status, 'mapped', sourceScenario);
    assert.deepEqual(mapping?.coreIds, [coreId], sourceScenario);
  }
  const cyaLabels = group.legacy.find(source => source.path.endsWith('/ccd-cyapage-label-filter.pipe.spec.ts'));
  const filteredLabels = cyaLabels.caseMappings.find(item => item.sourceScenario === 'should filter out all the complex labels');
  assert.equal(cyaLabels.sourceSpecSha256, '2534bf1309481e57fc14b44f950956c68ecd7753d76f1e2b61369314cb836217');
  assert.equal(filteredLabels.status, 'mapped');
  assert.deepEqual(filteredLabels.coreIds, ['CYA label filtering removes label fields from complex values and nested collections']);
  const rootLabel = cyaLabels.caseMappings.find(item => item.sourceScenario === 'should not filter out the label');
  assert.deepEqual(rootLabel?.coreIds, ['CYA label filtering keeps a root Label field while filtering Label children from complex values']);
  assert.deepEqual(counts, { mapped: 99, partial: 0, unmapped: 0 });
  assert.equal(group.consumerAcceptance, 'pending');
});

test('Toolkit current ReadFieldsFilter source additions retain exact mapped cases', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const sourcePath = 'projects/ccd-case-ui-toolkit/src/lib/shared/pipes/complex/ccd-read-fields-filter.pipe.spec.ts';
  const group = ledger.groups.find(item => item.id === 'toolkit-complex-field-render-and-filter-parity');
  const source = group.legacy.find(item => item.path === sourcePath);
  const toolkit = ledger.sources.toolkit;
  const baseline = toolkit.testFiles.find(item => item.path === sourcePath);
  const current = toolkit.sourceOverlays.find(item => item.revision === 'aa05ad3776c691e94d4665b425302c17fb9fb160')
    ?.testFiles.find(item => item.path === sourcePath);
  const expectedIds = [
    'Read field filtering migration contract isolated collection show-condition context parity evaluates DATE_RANGE collection conditions with applicantFirst=true',
    'Read field filtering migration contract isolated collection show-condition context parity evaluates DATE_RANGE collection conditions with applicantFirst=false',
    'Read field filtering migration contract isolated collection show-condition context parity evaluates SINGLE_DATE collection conditions with applicantFirst=true',
    'Read field filtering migration contract isolated collection show-condition context parity evaluates SINGLE_DATE collection conditions with applicantFirst=false',
    'Read field filtering migration contract isolated collection show-condition context parity evaluates an item before either sibling parent is rendered',
    'Read field filtering migration contract isolated collection show-condition context parity keeps sibling collection items independent across repeated renders',
    'Read field filtering migration contract isolated collection show-condition context parity hides date fields when the collection item has no date discriminator',
    'Read field filtering migration contract isolated collection show-condition context parity keeps root conditions for a prefixed complex field outside a collection',
    'Read field filtering migration contract isolated collection show-condition context parity does not mutate shared form data when sibling values include undefined',
    'Read field filtering migration contract Core read field pipe evaluates combined parent and nested conditions without mutating the parent value',
    'Read field filtering migration contract isolated collection show-condition context parity preserves a qualified collection condition beside an explicitly hidden date field',
    'Read field filtering migration contract isolated collection show-condition context parity keeps frozen shared data unchanged when a collection parent value is empty'
  ];
  const sourceHash = '974410ed83ab356335b12e50f19f340ca796579112759199118d811646a6a559';
  assert.equal(source.sourceSpecSha256, sourceHash);
  assert.equal(toolkit.revision, '64356ad3baa57f6dbb5b40bd946eda80317e2f8a');
  assert.deepEqual([baseline?.sourceSpecSha256, baseline?.caseInventory, baseline?.disposition],
    ['e263ba672c51f49d977a15d952ea4f833370833d1888d72b64fb162c83942c67', { active: 23, skipped: 0 }, 'mapped']);
  assert.deepEqual([current?.sourceSpecSha256, current?.caseInventory, current?.disposition],
    [sourceHash, { active: 32, skipped: 0 }, 'mapped']);
  assert.equal(source.caseInventory.active, 32);
  assert.equal(source.caseMappings.length, 32);
  assert.ok(expectedIds.every(id => group.core.some(item => item.id === id)));
  const newMappings = source.caseMappings.slice(-9);
  assert.equal(newMappings.filter(item => item.status === 'mapped').length, 9);
  assert.equal(newMappings.filter(item => item.status === 'partial').length, 0);
  assert.equal(newMappings.filter(item => item.status === 'unmapped').length, 0);
  assert.ok(newMappings.every(item => item.coreIds.every(id => group.core.some(core => core.id === id))));
  assert.deepEqual(newMappings.map(({ sourceScenario, status, coreIds }) => ({ sourceScenario, status, coreIds })), [
    {
      sourceScenario: 'evaluates DATE_RANGE and SINGLE_DATE collection show conditions across parent render order (four parameter combinations)',
      status: 'mapped',
      coreIds: expectedIds.slice(0, 4)
    },
    {
      sourceScenario: 'evaluates a collection item before either sibling parent is rendered',
      status: 'mapped',
      coreIds: [expectedIds[4]]
    },
    {
      sourceScenario: 'keeps separate collection items independent',
      status: 'mapped',
      coreIds: [expectedIds[5]]
    },
    {
      sourceScenario: 'preserves qualified collection conditions and explicitly hidden fields',
      status: 'mapped',
      coreIds: [expectedIds[10]]
    },
    {
      sourceScenario: 'hides date fields when a collection item has no date discriminator',
      status: 'mapped',
      coreIds: [expectedIds[6]]
    },
    {
      sourceScenario: 'preserves root conditions for a prefixed complex field outside a collection',
      status: 'mapped',
      coreIds: [expectedIds[7]]
    },
    {
      sourceScenario: 'does not mutate shared form data when sibling parent values include undefined',
      status: 'mapped',
      coreIds: [expectedIds[8]]
    },
    {
      sourceScenario: 'preserves nested collection parent values without mutating the parent item',
      status: 'mapped',
      coreIds: [expectedIds[9]]
    },
    {
      sourceScenario: 'does not mutate shared data when the collection parent value is empty',
      status: 'mapped',
      coreIds: [expectedIds[11]]
    }
  ]);
});

test('Toolkit case history display maps the pinned event-log assertions with consumer gaps', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'toolkit-case-history-event-log-display');
  const registered = new Set(inventory.editorUnit.required);
  const linked = new Set(group.core.map(item => item.id));
  const expected = [
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/history/case-history-viewer-field.component.spec.ts', '4edd11a6524972869ce23b26ca67f553e48fb3445eedb801496ccecb69e9345e', 1],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/history/event-log/event-log-details.component.spec.ts', 'aac700fafad1359b63be26910a6fc1737cd1228edc1afcd30a1dc5fa3f06683a', 2],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/history/event-log/event-log-table.component.spec.ts', 'b9e4ade019d5a92061f5d16f4e805d623aa6a99c446f3a50f459f052a1c29a9f', 15],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/history/event-log/event-log.component.spec.ts', '7a78e35e6b63d025853baedcb0f5d9be894a8f16caf9122c9f42c2c033d1d61e', 7],
  ];
  const counts = { mapped: 0, partial: 0, unmapped: 0 };

  assert.equal(group?.legacy.length, expected.length);
  for (const [path, hash, active] of expected) {
    const source = group.legacy.find(item => item.path === path);
    const inventorySource = ledger.sources.toolkit.testFiles.find(item => item.path === path);
    assert.equal(source?.sourceSpecSha256, hash, String(path));
    assert.equal(inventorySource?.sourceSpecSha256, hash, String(path));
    assert.deepEqual(source?.caseInventory, { active, skipped: 0 }, String(path));
    assert.deepEqual(inventorySource?.caseInventory, { active, skipped: 0 }, String(path));
    assert.equal(source?.caseMappings.length, active, String(path));
    assert.deepEqual(source?.scenarios, source?.caseMappings.map(item => item.sourceScenario), String(path));
    for (const mapping of source.caseMappings) {
      counts[mapping.status]++;
      assert.equal(mapping.coreIds.length === 0, mapping.status === 'unmapped', mapping.sourceScenario);
      assert.ok(mapping.coreIds.every(id => linked.has(id) && registered.has(id)), mapping.sourceScenario);
    }
  }
  assert.deepEqual(counts, { mapped: 25, partial: 0, unmapped: 0 });
  assert.equal(group.consumerAcceptance, 'pending');
  assert.ok(group.gaps.every(gap => !/subscriber-count/.test(gap)));
  assert.ok(group.gaps.every(gap => !/selection output payload|object identity/.test(gap)));
  const eventLogSource = group.legacy.find(source => source.path.endsWith('/event-log.component.spec.ts'));
  const standalone = eventLogSource.caseMappings.find(mapping => mapping.sourceScenario === 'should have log table with no historyDetails subscribers');
  const timeline = eventLogSource.caseMappings.find(mapping => mapping.sourceScenario === 'should have log table with one historyDetails subscriber');
  assert.deepEqual([standalone?.status, standalone?.coreIds], ['mapped', ['Case history display migration contract renders the event list and updates the visible details after pointer and keyboard selection']]);
  assert.deepEqual([timeline?.status, timeline?.coreIds], ['mapped', ['Case history display migration contract emits the clicked event ID from a rendered timeline link']]);
  const historySpec = readFileSync(new URL('./editor/history-display-parity.spec.ts', import.meta.url), 'utf8');
  assert.ok(historySpec.includes('eventLogTable.onCaseHistory.observers).toHaveLength(0)'));
  assert.ok(historySpec.includes('eventLogTable.onCaseHistory.observers).toHaveLength(1)'));
  const tableSource = group.legacy.find(source => source.path.endsWith('/event-log-table.component.spec.ts'));
  const selectedOutput = tableSource.caseMappings.find(mapping => mapping.sourceScenario === 'should fire onSelect event when another row is clicked');
  const selectedContract = 'Case history display migration contract renders the event list and updates the visible details after pointer and keyboard selection';
  assert.equal(selectedOutput?.status, 'mapped');
  assert.deepEqual(selectedOutput?.coreIds, [selectedContract]);
  assert.ok(readFileSync(new URL('./editor/history-display-parity.spec.ts', import.meta.url), 'utf8').includes('selectedEvents[0]).toBe(historyEvents[1]'));
  assert.ok(readFileSync(new URL('./editor/history-display-parity.spec.ts', import.meta.url), 'utf8').includes('selectedEvents[1]).toBe(historyEvents[0]'));
  assert.ok(group.legacy.flatMap(source => source.caseMappings).filter(mapping => mapping.sourceScenario === 'should emit event if hyperlink clicked').every(mapping => mapping.status === 'mapped'));
});

test('Toolkit document lifecycle crosswalk records exact sources including CaseFileViewService HTTP mapping', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const expected = [
    { path: 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/document/file-upload-progress.guard.spec.ts', sha: '0b47b3f1837aad8e5a33f794ea767f82b79fdbab5e8a3a4504c6129c399ce32e', active: 3 },
    { path: 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/document/file-upload-state.service.spec.ts', sha: 'fb46eb7df626632ec917336d7fc779e5311af7a14b33578ba29d816770c6d4ce', active: 3 },
    { path: 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/case-file-view/components/case-file-view-folder-selector/case-file-view-folder-selector.component.spec.ts', sha: '85611829cf8ba530d7ed99391a9c0e7a0a627f4ca6dc27dcda69e80c70a48c17', active: 4 },
    { path: 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/case-file-view/components/case-file-view-folder/case-file-view-folder-sort/case-file-view-folder-sort.component.spec.ts', sha: '6a6996f636d6cc3b493f99beff5277b886df05c61cc5a3e38368019996faa2b4', active: 4 },
    { path: 'projects/ccd-case-ui-toolkit/src/lib/shared/domain/case-file-view/document-tree-node/document-tree-node.model.spec.ts', sha: 'a8a7b483a5ed89faacf491a64089c2e354130041c5d69d189625c934eaf5713b', active: 8 }
  ];
  const groups = ['toolkit-document-upload-navigation-state', 'toolkit-case-file-tree-selection-sort'];
  for (const source of expected) {
    const record = ledger.sources.toolkit.testFiles.find(item => item.path === source.path);
    const group = ledger.groups.find(item => groups.includes(item.id) && item.legacy.some(item => item.path === source.path));
    const legacy = group?.legacy.find(item => item.path === source.path);
    assert.equal(record?.sourceSpecSha256, source.sha, source.path);
    assert.deepEqual(record?.caseInventory, { active: source.active, skipped: 0 }, source.path);
    assert.equal(record?.disposition, 'mapped', source.path);
    assert.equal(legacy?.sourceSpecSha256, source.sha, source.path);
    assert.deepEqual(legacy?.caseInventory, { active: source.active, skipped: 0 }, source.path);
    assert.equal(legacy?.caseMappings?.length, source.active, `${source.path}: one link per active case`);
    assert.ok(group?.core.every(contract => inventory.editorUnit.required.includes(contract.id)), group?.id);
  }

  const sort = ledger.groups.find(item => item.id === 'toolkit-case-file-tree-selection-sort')
    ?.legacy.find(item => item.path === expected[3].path);
  assert.deepEqual(sort?.caseMappings.slice(1, 3).map(item => item.status), ['mapped', 'mapped']);
  assert.ok(sort?.caseMappings.slice(1, 3).every(item =>
    item.coreIds.length === 1 && inventory.editorUnit.required.includes(item.coreIds[0])));

  const tree = ledger.groups.find(item => item.id === 'toolkit-case-file-tree-selection-sort')
    ?.legacy.find(item => item.path === expected[4].path);
  assert.deepEqual(tree?.caseMappings.filter(item => item.status === 'partial').map(item => item.sourceScenario), []);
  assert.deepEqual(tree?.caseMappings.filter(item => item.status === 'mapped' && item.coreIds.includes(
    'Document tree migration contract sorts Toolkit-formatted upload dates recursively in both directions and retains folder positions')).map(item => item.sourceScenario), [
    'should sort all documents by upload timestamp ASC and leave folders in the same position',
    'should sort all documents by upload timestamp DESC and leave folders in the same position'
  ]);

  const servicePath = 'projects/ccd-case-ui-toolkit/src/lib/shared/services/case-file-view/case-file-view.service.spec.ts';
  const service = ledger.sources.toolkit.testFiles.find(item => item.path === servicePath);
  assert.equal(service?.disposition, 'mapped');
  assert.equal(service?.sourceSpecSha256, '183541f3343011f4f4ded7c0ed56b10081d3ce682c1e5ec61b63526595b3afbe');
  assert.deepEqual(service?.caseInventory, { active: 9, skipped: 0 });
  const serviceGroup = ledger.groups.find(item => item.id === 'toolkit-case-file-view-service-http');
  const serviceEvidence = serviceGroup?.legacy.find(item => item.path === servicePath);
  assert.equal(serviceEvidence?.caseMappings?.length, 9);
  assert.ok(serviceEvidence?.caseMappings?.every(mapping => mapping.status === 'mapped'));
});

test('Toolkit CaseFileViewService HTTP cases map individually to the public Core boundary', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'toolkit-case-file-view-service-http');
  const sourcePath = 'projects/ccd-case-ui-toolkit/src/lib/shared/services/case-file-view/case-file-view.service.spec.ts';
  const source = ledger.sources.toolkit.testFiles.find(item => item.path === sourcePath);
  const legacy = group?.legacy.find(item => item.path === sourcePath);
  const required = inventory.editorUnit.required;
  const mappedIds = legacy?.caseMappings?.flatMap(mapping => mapping.coreIds) ?? [];
  const expectedIds = [
    'CaseFileViewService public migration contract creates the public case file view service',
    'CaseFileViewService public migration contract retrieves categories and documents from the configured case URL',
    'CaseFileViewService public migration contract returns null without a request when the category URL is not configured',
    'CaseFileViewService public migration contract maps GET 400 response fields to HttpError',
    'CaseFileViewService public migration contract maps GET 404 response fields to HttpError',
    'CaseFileViewService public migration contract updates a document category at the configured case URL and returns the response body',
    'CaseFileViewService public migration contract returns null without a request when the document data URL is not configured',
    'CaseFileViewService public migration contract maps PUT 400 response fields to HttpError',
    'CaseFileViewService public migration contract maps PUT 404 response fields to HttpError'
  ];
  assert.equal(source?.disposition, 'mapped');
  assert.equal(source?.sourceSpecSha256, '183541f3343011f4f4ded7c0ed56b10081d3ce682c1e5ec61b63526595b3afbe');
  assert.deepEqual(source?.caseInventory, { active: 9, skipped: 0 });
  assert.equal(legacy?.sourceSpecSha256, source?.sourceSpecSha256);
  assert.deepEqual(legacy?.caseInventory, source?.caseInventory);
  assert.equal(legacy?.caseMappings?.length, 9);
  assert.equal(group?.disposition, 'redesign');
  assert.ok(legacy?.caseMappings?.every(mapping => mapping.status === 'mapped' && mapping.coreIds.length === 1));
  assert.deepEqual(mappedIds, expectedIds);
  assert.ok(group?.core.every(contract => required.includes(contract.id)));
  assert.deepEqual(group?.entryPoints, ['@hmcts/rpx-xui-core-lib/case/read-fields', '@hmcts/rpx-xui-core-lib/case/notifier']);
  assert.ok(group?.gaps.some(gap => /configures the correct endpoint values/.test(gap)));
});

test('Toolkit profile server response mapping covers channels and jurisdictions', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'toolkit-profile-and-staff-search-configuration-parity');
  const source = group.legacy.find(item => item.path === 'projects/ccd-case-ui-toolkit/src/lib/shared/services/profile/profile.service.spec.ts');
  const mapping = source.caseMappings.find(item => item.sourceScenario === 'should retrieve profile from server');

  assert.equal(mapping.status, 'mapped');
  assert.ok(group.core.some(item => item.lane === 'editorUnit' && item.id === 'ProfileService Toolkit parity requests and transforms the server profile using the legacy endpoint and headers'));
  assert.ok(group.gaps.every(gap => !/channels and jurisdictions/i.test(gap)));
});

test('CommonLib form and invitation crosswalk covers source journeys and preserves consumer gates', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'common-form-composition-and-invitation-submission-parity');
  const declared = new Set(group.core.map(({ id }) => typeof id === 'string' ? id : id.title));

  assert.deepEqual(group.legacy.map(item => item.caseInventory), [
    { active: 3, skipped: 0 }, { active: 20, skipped: 0 }, { active: 6, skipped: 0 }
  ]);
  for (const source of group.legacy) {
    const row = ledger.sources.common.testFiles.find(item => item.path === source.path);
    assert.equal(row.sourceSpecSha256, source.sourceSpecSha256);
    assert.deepEqual(row.caseInventory, source.caseInventory);
    assert.equal(source.caseMappings.length, source.caseInventory.active);
    for (const mapping of source.caseMappings) {
      assert.ok(mapping.coreIds.length > 0);
      assert.ok(mapping.coreIds.every(id => declared.has(id) && (
        inventory.editorUnit.required.includes(id) || inventory.unit.required.includes(id) || inventory.browser.required.some(item => item.title === id)
      )));
    }
  }
  assert.equal(group.legacy[1].caseMappings.filter(item => item.status !== 'mapped').length, 0);
  assert.deepEqual(group.legacy[2].caseMappings.slice(2, 4).map(item => item.coreIds), [
    ['Invitation form forwards exact input configuration, validation messages and form group to each child input'],
    ['Invitation form forwards the roles form and role error to the permission child']
  ]);
  assert.ok(group.legacy[2].caseMappings.slice(2, 4).every(item => item.status === 'mapped'));
  assert.ok(group.gaps.some(gap => /consumer authorization and live invitation routing/i.test(gap)));
  assert.ok(group.gaps.every(gap => !/textarea-hint and date-edit sequences are partial/i.test(gap)));
  assert.equal(group.consumerAcceptance, 'pending');
});

test('Toolkit Create Case filters map the four direct selection and ACL contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const sourcePath = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/create-case-filters/create-case-filters.component.spec.ts';
  const group = ledger.groups.find(item => item.id === 'toolkit-create-case-filters-parity');
  const source = group?.legacy.find(item => item.path === sourcePath);
  const expected = [
    ['should select the jurisdiction if there is only one jurisdiction', 'Case filter intake auto-selects the only jurisdiction without choosing among its multiple case types'],
    ['should select the caseType if there is only one caseType', 'Case filter intake auto-selects a case type only after jurisdiction is chosen from multiple jurisdictions'],
    ['should return blank list of events when user doesnt have create access', 'Case filter intake keeps a placeholder-only event selector and Start disabled when no create ACL matches the user'],
    ['should return events list based on the create access to user', 'Case filter intake shows only create events for the eligible role and submits the selected permitted event']
  ];

  assert.equal(ledger.sources.toolkit.revision, '64356ad3baa57f6dbb5b40bd946eda80317e2f8a');
  assert.equal(source?.sourceSpecSha256, 'fda612504761384875f1159ff0c59c40b956268d5131e6d5f92d80957d752663');
  for (const [scenario, id] of expected) {
    const mapping = source?.caseMappings.find(item => item.sourceScenario === scenario);
    assert.equal(mapping?.status, 'mapped', scenario);
    assert.deepEqual(mapping?.coreIds, [id], scenario);
    assert.ok(inventory.editorUnit.required.includes(id), `${scenario}: required Core contract`);
    assert.ok(group.core.some(item => item.lane === 'editorUnit' && item.id === id), `${scenario}: source crosswalk`);
  }
  assert.ok(group.gaps.some(gap => /mocked ordering calls and returned array identity remain partial/i.test(gap)));
  assert.equal(group.owner.acceptance, 'pending');
  assert.equal(group.consumerAcceptance, 'pending');
});

test('Toolkit SearchService maps active transport cases and retains the six disabled cases', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const sourcePath = 'projects/ccd-case-ui-toolkit/src/lib/shared/services/search/search.service.spec.ts';
  const group = ledger.groups.find(item => item.id === 'toolkit-search-service-transport-parity');
  const source = group?.legacy.find(item => item.path === sourcePath);
  const sourceInventory = ledger.sources.toolkit.testFiles.find(item => item.path === sourcePath);

  assert.equal(ledger.sources.toolkit.revision, '64356ad3baa57f6dbb5b40bd946eda80317e2f8a');
  assert.deepEqual(source?.caseInventory, { active: 15, skipped: 6 });
  assert.equal(source?.sourceSpecSha256, '918aed0eb88e2363f6c427e675467282590e3de8084ce81a3d2a1e9c96a60c15');
  assert.equal(source?.caseMappings.length, 15);
  assert.equal(source?.skippedScenarios.length, 6);
  assert.deepEqual(sourceInventory?.caseInventory, { active: 15, skipped: 6 });
  assert.equal(sourceInventory?.disposition, 'mapped');
  for (const item of source?.caseMappings ?? []) {
    assert.ok(item.coreIds.length > 0, item.sourceScenario);
    assert.ok(item.coreIds.every(id => group.core.some(core => core.id === id)), item.sourceScenario);
    assert.ok(item.coreIds.every(id => inventory.editorUnit.required.includes(id)), item.sourceScenario);
  }
  const wireScenario = 'should call backend with right URL, authorization and method for search input';
  const wireId = 'Case Search filters renders ordered CCD writers with a conditional nested control and preserves Apply and Reset';
  const wire = source?.caseMappings.find(item => item.sourceScenario === wireScenario);
  assert.deepEqual([wire?.sourceLine, wire?.status, wire?.coreIds], [208, 'mapped', [wireId]]);
  assert.ok(mapping.features.find(item => item.feature === 'Case Search filter writers and saved selections')
    ?.contracts.editorUnit.includes(wireId));
  assert.deepEqual(source?.caseMappings.filter(item => item.status === 'partial'), []);
  assert.deepEqual(source?.caseMappings.find(item => item.sourceLine === 324)?.status, 'mapped');
  assert.equal(group.owner.acceptance, 'pending');
  assert.equal(group.consumerAcceptance, 'pending');
});

test('Toolkit CaseEdit maps hidden-field navigation and unresolved parent cases to Core outcomes', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const sourcePath = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/case-editor/case-edit/case-edit.component.spec.ts';
  const sourceSha256 = 'b262754321436961fc9acc171477aada9daa2865c5fe29a05a5711be29210763';
  const sourceScenarios = [
    'should navigate to next page when next is called and retain hidden simple form fields with retain_hidden_value = true',
    'should navigate to next page when next is called and clear hidden complex form field',
    'should navigate to next page when next is called and clear hidden collection form field',
    'should navigate to previous page when previous is called and retain hidden simple form fields with retain_hidden_value = true',
    'should navigate to previous page when previous is called and clear hidden complex form field',
    'should navigate to previous page when previous is called and clear hidden collection form field',
    'should navigate to next page when next is called and do not clear READONLY hidden field value',
    'should navigate to next page when next is called and do not clear visible field',
    'should navigate to previous page when previous is called and do not clear READONLY hidden field value',
    'should navigate to previous page when previous is called and do not clear visible field',
    'should not delete sub-field value if the FormGroup for the parent Complex hidden field cannot be determined',
    'should not delete sub-field values if the FormArray for Complex hidden field parents collection cannot be determined',
    'should not delete sub-field value if the FormGroup for the parent Complex hidden field cannot be determined',
    'should not delete sub-field values if the FormArray for Complex hidden field parents collection cannot be determined'
  ];
  const newlyMappedScenarios = sourceScenarios.slice(6);
  const group = ledger.groups.find(item => item.id === 'toolkit-case-edit-hidden-navigation-purge');
  const sourceRecord = ledger.sources.toolkit.testFiles.find(item => item.path === sourcePath);

  assert.equal(sourceRecord?.sourceSpecSha256, sourceSha256);
  assert.deepEqual(sourceRecord?.caseInventory, { active: 63, skipped: 0 });
  assert.deepEqual(group?.legacy[0]?.caseInventory, { active: 63, skipped: 0 });
  assert.equal(group?.legacy[0]?.sourceSpecSha256, sourceSha256);
  assert.deepEqual(group?.legacy[0]?.scenarios, sourceScenarios.slice(0, 6).concat(newlyMappedScenarios));
  assert.equal(group?.core.length, 12);
  assert.ok(group?.core.every(contract => inventory.editorUnit.required.includes(contract.id)));
  assert.deepEqual(group?.scenarioMappings.map(mapping => mapping.legacy), newlyMappedScenarios);
  assert.ok(group?.scenarioMappings.every(mapping => mapping.status === 'mapped' && mapping.core.lane === 'editorUnit'));
  assert.deepEqual(group?.scenarioMappings.slice(-4).map(mapping => [mapping.note, mapping.core.id]), [
    [
      'The pinned source repeats this title for its Next and Back cases; this mapping occurrence is the Next case.',
      'CaseEdit navigation with real hidden-field purging keeps retained Complex data when its parent FormGroup cannot be resolved on Next'
    ],
    [
      'The pinned source repeats this title for its Next and Back cases; this mapping occurrence is the Next case.',
      'CaseEdit navigation with real hidden-field purging keeps retained Collection data when its parent FormArray cannot be resolved on Next'
    ],
    [
      'The pinned source repeats this title for its Next and Back cases; this mapping occurrence is the Back case.',
      'CaseEdit navigation with real hidden-field purging keeps retained Complex data when its parent FormGroup cannot be resolved on Back'
    ],
    [
      'The pinned source repeats this title for its Next and Back cases; this mapping occurrence is the Back case.',
      'CaseEdit navigation with real hidden-field purging keeps retained Collection data when its parent FormArray cannot be resolved on Back'
    ]
  ]);
  assert.ok(group?.gaps.includes('The pinned CaseEdit assertions outside the mapped behavior groups still need assessment. Consumer application integration, release and human acceptance remain open.'));
});

test('Toolkit CaseEdit refresh and confirmation map exact source assertions to registered Core contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'toolkit-case-edit-refresh-and-confirmation');
  const source = group?.legacy[0];

  assert.equal(source?.sourceSpecSha256, 'b262754321436961fc9acc171477aada9daa2865c5fe29a05a5711be29210763');
  assert.deepEqual(source?.caseInventory, { active: 63, skipped: 0 });
  assert.deepEqual(source?.caseMappings.map(item => [item.sourceLine, item.status]), [
    [885, 'mapped'], [913, 'mapped'], [1139, 'mapped'], [1150, 'mapped'], [1163, 'mapped'], [1178, 'mapped'], [1187, 'mapped'],
    [1817, 'mapped'], [1825, 'mapped'], [1833, 'mapped'], [1848, 'mapped']
  ]);
  assert.deepEqual(source?.scenarios, source?.caseMappings.map(item => item.sourceScenario));
  assert.deepEqual(group?.core.map(contract => contract.id), [...new Set(source?.caseMappings.flatMap(item => item.coreIds))]);
  assert.ok(group?.core.every(contract => contract.lane === 'editorUnit' && inventory.editorUnit.required.includes(contract.id)));
  assert.equal(source?.caseMappings.at(-1).sourceScenario, 'closes modal on Escape key (direct call to handler)');
  assert.match(source?.caseMappings.at(-1).note, /invokes onRefreshModalOk directly/);
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');

  const terminal = ledger.groups.find(item => item.id === 'toolkit-case-edit-terminal-review-routing');
  const terminalSource = terminal?.legacy[0];
  assert.equal(terminalSource?.sourceSpecSha256, source?.sourceSpecSha256);
  assert.deepEqual(terminalSource?.caseMappings.map(item => [item.sourceLine, item.status]), [
    [851, 'mapped'], [862, 'mapped'], [873, 'mapped']
  ]);
  assert.deepEqual(terminalSource?.scenarios, terminalSource?.caseMappings.map(item => item.sourceScenario));
  assert.deepEqual(terminal?.core.map(contract => contract.id), terminalSource?.caseMappings.flatMap(item => item.coreIds));
  assert.ok(terminal?.core.every(contract => contract.lane === 'editorUnit' && inventory.editorUnit.required.includes(contract.id)));
});

test('Toolkit CaseEdit maps all six field-level hidden READONLY control shapes', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'toolkit-case-edit-readonly-field-navigation');
  const source = group?.legacy[0];
  const next = 'CaseEdit navigation with real hidden-field purging preserves hidden READONLY and visible field values on Next';
  const back = 'CaseEdit navigation with real hidden-field purging preserves hidden READONLY and visible field values on Back';

  assert.equal(source?.sourceSpecSha256, 'b262754321436961fc9acc171477aada9daa2865c5fe29a05a5711be29210763');
  assert.deepEqual(source?.caseMappings.map(row => [row.sourceLine, row.status, row.coreIds]), [
    [438, 'mapped', [next]], [461, 'mapped', [next]], [484, 'mapped', [next]],
    [555, 'mapped', [back]], [578, 'mapped', [back]], [601, 'mapped', [back]]
  ]);
  assert.deepEqual(source?.scenarios, source?.caseMappings.map(row => row.sourceScenario));
  assert.ok(group?.core.every(item => item.lane === 'editorUnit' && inventory.editorUnit.required.includes(item.id)));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('Toolkit CaseEdit direct-submit and cross-case task guards map to required Core contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const sourcePath = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/case-editor/case-edit/case-edit.component.spec.ts';
  const sourceSha256 = 'b262754321436961fc9acc171477aada9daa2865c5fe29a05a5711be29210763';
  const sourceRecord = ledger.sources.toolkit.testFiles.find(item => item.path === sourcePath);
  const directSubmit = ledger.groups.find(item => item.id === 'toolkit-case-edit-basic-navigation');
  const crossCase = ledger.groups.find(item => item.id === 'toolkit-case-edit-cross-case-task-completion-protection');
  const directSubmitId = 'Case edit navigation and completion contract redirects direct submit entry to the earliest ordered wizard page';
  const crossCaseId = 'Case edit task completion delivery contract skips completion and clears context when the session task belongs to a different case';
  const directScenario = 'should redirect to first wizard page when user navigates directly to submit without initialUrl';
  const crossCaseScenario = 'should submit the case and clear client context without completing task when case ids do not match';

  assert.equal(sourceRecord?.sourceSpecSha256, sourceSha256);
  assert.equal(directSubmit?.legacy[0]?.sourceSpecSha256, sourceSha256);
  assert.ok(directSubmit?.legacy[0]?.scenarios.includes(directScenario));
  assert.deepEqual(directSubmit?.scenarioMappings.find(item => item.legacy === directScenario), {
    legacy: directScenario,
    sourcePath,
    sourceCommit: 'b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc',
    core: { lane: 'editorUnit', id: directSubmitId },
    status: 'mapped'
  });
  assert.equal(crossCase?.legacy[0]?.sourceSpecSha256, sourceSha256);
  assert.deepEqual(crossCase?.legacy[0]?.caseMappings, [{
    sourceScenario: crossCaseScenario,
    sourceLine: 1488,
    status: 'mapped',
    coreIds: [crossCaseId],
    note: 'The Core test asserts the event submit runs, the unrelated task is not assigned or completed, client context is cleared, the submitted output fires, and the mismatch diagnostic is emitted.'
  }]);
  assert.ok([directSubmitId, crossCaseId].every(id => inventory.editorUnit.required.includes(id)));
  const pageFeature = mapping.features.find(item => item.feature === 'Case editor: page navigation and submission');
  assert.ok([directSubmitId, crossCaseId].every(id => pageFeature?.contracts.editorUnit.includes(id)));
  assert.ok(crossCase?.gaps.some(gap => /other active CaseEdit assertions and consumer integration remain open/.test(gap)));
});

test('Toolkit Case Flags task delivery maps exact source outcomes to required Core contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'toolkit-case-edit-case-flags-task-completion');
  const source = group?.legacy[0];
  assert.equal(source?.sourceSpecSha256, 'b262754321436961fc9acc171477aada9daa2865c5fe29a05a5711be29210763');
  assert.deepEqual(source?.caseMappings.map(item => [item.sourceLine, item.status]), [
    [1412, 'mapped'], [1450, 'mapped'], [1530, 'mapped']
  ]);
  assert.deepEqual(source?.scenarios, source?.caseMappings.map(item => item.sourceScenario));
  assert.deepEqual(group?.core.map(contract => contract.id), source?.caseMappings.flatMap(item => item.coreIds));
  assert.ok(group?.core.every(contract => contract.lane === 'editorUnit' && inventory.editorUnit.required.includes(contract.id)));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('Toolkit successful CaseEdit submissions map ordinary and Case Flags source occurrences', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'toolkit-case-edit-successful-submission-preparation');
  const source = group?.legacy[0];
  const prefix = 'Case editor submission data contract ';
  const direct = `${prefix}sanitises a successful ordinary submission and clears its cached case and task context`;
  const accepted = `${prefix}sanitises an accepted ordinary event and clears its cached case and task context`;
  const flags = `${prefix}clears persisted case data after confirmation and leaves flag submission fields available`;

  assert.equal(source?.sourceSpecSha256, 'b262754321436961fc9acc171477aada9daa2865c5fe29a05a5711be29210763');
  assert.deepEqual(source?.caseMappings.map(item => [item.sourceLine, item.status, item.coreIds]), [
    [1198, 'mapped', [direct]], [1328, 'mapped', [accepted]], [1371, 'mapped', [flags]], [1567, 'mapped', [flags]]
  ]);
  assert.deepEqual(source?.scenarios, source?.caseMappings.map(item => item.sourceScenario));
  assert.deepEqual(group?.core, [direct, accepted, flags].map(id => ({ lane: 'editorUnit', id })));
  const formsFeature = mapping.features.find(item => item.feature === 'Case editor: fields and forms');
  assert.ok(group.core.every(({ id }) => inventory.editorUnit.required.includes(id) && formsFeature?.contracts.editorUnit.includes(id)));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('Toolkit CaseEdit reconciles every source occurrence without merging repeated titles', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const source = JSON.parse(readFileSync(new URL('./toolkit-case-edit-source-occurrences.json', import.meta.url), 'utf8'));
  const record = ledger.sources.toolkit.testFiles.find(item => item.path === source.sourcePath);
  const groups = new Map(ledger.groups.map(group => [group.id, group]));
  const lines = source.cases.map(item => item.sourceLine);
  const required = new Set(inventory.editorUnit.required);

  assert.equal(source.revision, 'befe384f55ac08123c3f81fe30cbdabc784fe0f0');
  assert.equal(source.sourceSpecSha256, record?.sourceSpecSha256);
  assert.deepEqual({ active: source.active, skipped: source.skipped }, record?.caseInventory);
  assert.equal(source.cases.length, source.active);
  assert.deepEqual(lines, [...new Set(lines)].sort((first, second) => first - second));

  for (const item of source.cases) {
    const group = groups.get(item.group);
    const sourceRecord = group?.legacy.find(entry => entry.path === source.sourcePath);
    const groupedContracts = new Set(group?.core.map(contract => contract.id));
    assert.ok(sourceRecord?.scenarios.includes(item.sourceScenario), item.sourceLine);
    assert.equal(item.status, 'mapped', item.sourceLine);
    assert.ok(item.coreIds.length > 0 && item.coreIds.every(id => groupedContracts.has(id) && required.has(id)), item.sourceLine);
  }

  for (const [fieldLine, pageLine] of [[415, 628], [532, 923]]) {
    const field = source.cases.find(item => item.sourceLine === fieldLine);
    const page = source.cases.find(item => item.sourceLine === pageLine);
    assert.equal(field?.sourceScenario, page?.sourceScenario);
    assert.notDeepEqual(field?.coreIds, page?.coreIds);
  }
});

test('Toolkit case creation pins all active source scenarios to the rendered Core lifecycle boundary', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const sourcePath = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/case-editor/case-create/case-create.component.spec.ts';
  const sourceSha256 = '6d8b774bb4099882a7ac745de1d1984f766a8c7b0871100cac1915ccb95488fd';
  const titles = [
    'case creation waits for its event trigger before rendering and forwards create and validation callbacks',
    'case creation updates an existing draft and forwards cancelled and submitted events',
    'case creation reports trigger failure without rendering or announcing the edit child'
  ];
  const sourceScenarios = [
    'should get event trigger on loading and announce it',
    'should emit submitted event when submitted emitter is called',
    'should emit cancelled event when cancelled emitter is called',
    'should create case with sanitised data when form submitted',
    'should validate case details with sanitised data when validated',
    'should create a draft when saveDraft called with sanitised data',
    'should update draft when saveDraft called with sanitised data for second time',
    'should alert warning message and never announce event trigger if getting event trigger fails'
  ];
  const record = ledger.sources.toolkit.testFiles.find(item => item.path === sourcePath);
  const group = ledger.groups.find(item => item.id === 'toolkit-case-create-lifecycle');
  assert.equal(record?.disposition, 'mapped');
  assert.equal(record?.sourceSpecSha256, sourceSha256);
  assert.deepEqual(record?.caseInventory, { active: 8, skipped: 0 });
  assert.deepEqual(group?.legacy[0]?.caseInventory, { active: 8, skipped: 0 });
  assert.equal(group?.legacy[0]?.sourceSpecSha256, sourceSha256);
  assert.deepEqual(group?.legacy[0]?.scenarios, sourceScenarios);
  assert.equal(group?.core.length, titles.length);
  assert.deepEqual(group?.core.map(item => item.id.title), titles);
  assert.ok(group?.gaps.some(gap => /complete CaseEdit form internals are not retested/.test(gap)));
  assert.ok(group?.gaps.some(gap => /consumer migration, backend behavior, release and human acceptance/.test(gap)));
  assert.ok(group?.core.every(item => inventory.editorDrivers.required.some(required =>
    required.projectName === item.id.projectName && required.title === item.id.title && required.file === item.id.file)));
});

test('Toolkit dialog source scenarios map to required Core dialog outcomes', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  /** @type {Array<[string, string, number]>} */
  const expected = [
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/dialogs/delete-or-cancel-dialog/delete-or-cancel-dialog.component.spec.ts', 'ff46b38214cf9932040202358744092b63b564ef4b7943509d1bff236062b829', 3],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/dialogs/document-dialog/document-dialog.component.spec.ts', '085405b040597749c8dcef9b386ddaee832f82b8361bed2b5b43ac71707557f0', 1],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/dialogs/remove-dialog/remove-dialog.component.spec.ts', 'ca6057f9526a079f557cf99361d9a83be27a17b35a49d7ef6ca027a63eb7fa40', 3],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/dialogs/save-or-discard-dialog/save-or-discard-dialog.component.spec.ts', 'fa52bbc43f1f7b55f5a1a1c530f8de013c25644911458b2d079689107d866453', 3]
  ];
  const group = ledger.groups.find(item => item.id === 'toolkit-dialog-action-results-parity');
  for (const [path, sha256, active] of expected) {
    const source = ledger.sources.toolkit.testFiles.find(item => item.path === path);
    const mapped = group?.legacy.find(item => item.path === path);
    assert.equal(source?.disposition, 'mapped', path);
    assert.equal(source?.sourceSpecSha256, sha256, path);
    assert.deepEqual(source?.caseInventory, { active, skipped: 0 }, path);
    assert.equal(mapped?.sourceSpecSha256, sha256, path);
    assert.deepEqual(mapped?.caseInventory, { active, skipped: 0 }, path);
    assert.equal(mapped?.scenarios.length, active, `${path}: all active source scenarios are named`);
    assert.deepEqual(mapped?.caseMappings.map(item => item.sourceScenario), mapped?.scenarios, `${path}: all scenarios are mapped in order`);
    for (const mappingCase of mapped?.caseMappings ?? []) {
      assert.ok(mappingCase.coreIds.length > 0, `${path}/${mappingCase.sourceScenario}: Core outcome is required`);
      for (const coreId of mappingCase.coreIds) {
        const core = group?.core.find(item => item.id.projectName === coreId.projectName && item.id.title === coreId.title && item.id.file === coreId.file);
        assert.ok(core, `${path}/${mappingCase.sourceScenario}: Core contract appears in the group`);
        assert.ok(inventory.editorDrivers.required.some(item => item.projectName === coreId.projectName && item.title === coreId.title && item.file === coreId.file), `${path}/${mappingCase.sourceScenario}: Core contract is required`);
      }
    }
  }
  assert.equal(expected.reduce((total, [, , active]) => total + active, 0), 10);
  assert.ok(group?.core.some(item => item.id.title.includes('returns Delete')));
  assert.ok(group?.core.some(item => item.id.title.includes('returns Remove')));
  assert.ok(group?.core.some(item => item.id.title.includes('returns Save')));
  assert.ok(group?.core.some(item => item.id.title.includes('returns Discard')));
});

test('Toolkit presentation batch pins all five source specs and links current Core behavior contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  /** @type {Array<[string, string, number]>} */
  const expected = [
    ['projects/ccd-case-ui-toolkit/src/lib/components/banners/alert/alert-icon-class.pipe.spec.ts', 'e018cfd84a41f17feeb63a199ce229f0e1add51689fc900b16e555fca2d5b489', 2],
    ['projects/ccd-case-ui-toolkit/src/lib/components/banners/notification-banner/notification-banner.component.spec.ts', '768fc9a7c6fad60e402c6b3443ee6376e10414008a4390c9d90812decdfb3a1a', 5],
    ['projects/ccd-case-ui-toolkit/src/lib/components/header/header-bar/header-bar.component.spec.ts', '78d34fd3c1d50ca95b80d21337063e4881ffd35a2fdc3b4273f88d4c63085b08', 2],
    ['projects/ccd-case-ui-toolkit/src/lib/components/tabs/tabs.component.spec.ts', '9867880a415c85b93e3008629be27d0c05ec805de31055644fb30fdd1b07f1d7', 3],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/case-header/case-header.component.spec.ts', '9d19007366b209f7b972c362bf4a804631b98f34c01cbb2684abd0d0c843b806', 3]
  ];
  const group = ledger.groups.find(item => item.id === 'toolkit-presentation-components-parity');
  for (const [path, sourceSpecSha256, active] of expected) {
    const source = ledger.sources.toolkit.testFiles.find(item => item.path === path);
    const crosswalk = group?.legacy.find(item => item.path === path);
    assert.equal(source?.disposition, 'mapped', path);
    assert.equal(source?.sourceSpecSha256, sourceSpecSha256, path);
    assert.deepEqual(source?.caseInventory, { active, skipped: 0 }, path);
    assert.equal(crosswalk?.sourceSpecSha256, sourceSpecSha256, path);
    assert.deepEqual(crosswalk?.caseInventory, { active, skipped: 0 }, path);
    assert.equal(source?.scenarios.length, active, `${path}: every active source case is named`);
    assert.deepEqual(crosswalk?.caseMappings.map(item => item.sourceScenario), source?.scenarios, `${path}: every source case has a mapping`);
    for (const mappingCase of crosswalk?.caseMappings ?? []) {
      assert.ok(mappingCase.coreIds.length > 0, `${path}/${mappingCase.sourceScenario}: Core evidence is required`);
      for (const coreId of mappingCase.coreIds) {
        const matches = (left, right) => typeof left === 'object' && typeof right === 'object' ? Object.keys(right).every(key => left[key] === right[key]) : left === right;
        const contract = group?.core.find(item => matches(item.id, coreId));
        assert.ok(contract, `${path}/${mappingCase.sourceScenario}: ${JSON.stringify(coreId)} is listed in the parity group`);
        assert.ok(inventory[contract.lane]?.required.some(item => matches(item.id ?? item, coreId)), `${path}/${mappingCase.sourceScenario}: ${JSON.stringify(coreId)} is required in ${contract.lane}`);
      }
    }
  }
  assert.equal(expected.reduce((total, [, , active]) => total + active, 0), 15);
  assert.ok(group?.gaps.some(gap => /label-field Markdown/.test(gap)));
  assert.ok(group?.gaps.some(gap => /human acceptance/.test(gap)));
});

test('Toolkit palette registry crosswalk maps every pinned constructor scenario', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/palette.service.spec.ts';
  const hash = '85f95c2facb1c8c174cf27e2694b0b8f9f1bfaaea580ba69f28c66ead1cb3779';
  const ids = [
    'Search and editor field registry retains every scalar, complex, launcher and unsupported read and write constructor',
    'Search and editor field registry matches Toolkit palette source cases for null field types and exact launcher arguments'
  ];
  const focusedScenarios = new Set([
    'should get UnsupportedField component class for unknown input',
    'should get LinkedCasesFieldComponent component class for ComponentLauncher field with argument of "LinkedCases"',
    'should get UnsupportedFieldComponent component class for ComponentLauncher field with unknown argument'
  ]);
  const sourceScenarios = [
    'should get UnsupportedField component class for unknown input',
    'should get ReadTextField component class for Text input',
    'should get WriteTextField component class for Text input',
    'should get ReadTextField component class for Postcode input',
    'should get WriteTextField component class for Postcode input',
    'should get ReadComplexField component class for ComplexType input',
    'should get WriteComplexField component class for Complex input',
    'should get ReadNumberField component class for Number input',
    'should get WriteNumberField component class for Number input',
    'should get ReadYesNoField component class for YesOrNo input',
    'should get WriteYesNoField component class for Text input',
    'should get ReadEmailField component class for Email input',
    'should get WriteEmailField component class for Email input',
    'should get ReadPhoneUKField component class for Phone UK input',
    'should get WritePhoneUKField component class for Phone UK input',
    'should get ReadDateField component class for Date input',
    'should get WriteDateContainer component class for Date input',
    'should get ReadDateTimeField component class for DateTime input',
    'should get WriteDateTimeContainer component class for DateTime input',
    'should get ReadFixedListField component class for FixedList input',
    'should get WriteFixedListField component class for FixedList input',
    'should get ReadMoneyGbpField component class for MoneyGBP input',
    'should get WriteMoneyGbpField component class for MoneyGBP input',
    'should get ReadCollectionField component class for Collection input',
    'should get WriteCollectionField component class for Collection input',
    'should get ReadTextAreaField component class for TextArea input',
    'should get WriteTextAreaField component class for TextArea input',
    'should get ReadRichTextAreaField component class for RichTextArea input',
    'should get WriteRichTextAreaField component class for RichTextArea input',
    'should get ReadMultiSelectListField component class for MultiSelectList input',
    'should get WriteMultiSelectListField component class for MultiSelectList input',
    'should get ReadDocumentField component class for Document input',
    'should get WriteDocumentField component class for Document input',
    'should get ReadComplexFieldComponent component class for Complex field with AddressUK complex type',
    'should get WriteAddressFieldComponent component class for Complex field with AddressUK complex type',
    'should get ReadComplexFieldComponent component class for Complex field with AddressGlobalUK complex type',
    'should get WriteAddressFieldComponent component class for Complex field with AddressGlobalUK complex type',
    'should get ReadOrderSummaryFieldComponent component class for Complex field with OrderSummary complex type',
    'should get WriteOrderSummaryFieldComponent component class for Complex field with OrderSummary complex type',
    'should get ReadCaseLinkFieldComponent component class for Complex field with CaseLink complex type',
    'should get WriteCaseLinkFieldComponent component class for Complex field with CaseLink complex type',
    'should get ReadJudicialUserFieldComponent component class for Complex field with JudicialUser complex type',
    'should get WriteJudicialUserFieldComponent component class for Complex field with JudicialUser complex type',
    'should get ReadStaffUserFieldComponent component class for Complex field with StaffUser complex type',
    'should get WriteStaffUserFieldComponent component class for Complex field with StaffUser complex type',
    'should get CasePaymentHistoryViewerFieldComponent component class for CasePaymentHistoryViewer regardless of read/write',
    'should get WriteDynamicMultiSelectList component class for input',
    'should get ReadDynamicMultiSelectList component class for input',
    'should get LabelFieldComponent component class for Label regardless of read/write',
    'should get WaysToPayFieldComponent component class for WaysToPayFieldComponent regardless of read/write',
    'should get CaseFileViewFieldComponent component class for ComponentLauncher field with argument of "CaseFileView"',
    'should get LinkedCasesFieldComponent component class for ComponentLauncher field with argument of "LinkedCases"',
    'should get LinkedCasesFieldComponent component class for ComponentLauncher field with argument of "LinkedCases"',
    'should get UnsupportedFieldComponent component class for ComponentLauncher field with unknown argument',
    'should get WriteCaseFlagFieldComponent component class for FlagLauncher input',
    'should get ReadCaseFlagFieldComponent component class for FlagLauncher input'
  ];
  const source = ledger.sources.toolkit.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'toolkit-palette-registry-source-cases');
  const legacy = group?.legacy.find(item => item.path === path);
  assert.deepEqual([source?.disposition, source?.sourceSpecSha256, source?.caseInventory], ['mapped', hash, { active: 56, skipped: 0 }]);
  assert.equal(legacy?.sourceSpecSha256, hash);
  assert.deepEqual(source?.scenarios, sourceScenarios);
  assert.deepEqual(legacy?.scenarios, sourceScenarios);
  assert.deepEqual(legacy?.caseMappings, sourceScenarios.map(sourceScenario => ({
    sourceScenario,
    coreIds: [focusedScenarios.has(sourceScenario) ? ids[1] : ids[0]],
    status: 'mapped'
  })));
  assert.equal(legacy?.caseMappings.filter(item => item.status === 'mapped').length, 56);
  assert.ok(legacy?.caseMappings.every(item => item.coreIds.length > 0 && item.coreIds.every(id => ids.includes(id))));
  assert.ok(group.core.every(item => ids.includes(item.id) && inventory.editorUnit.required.includes(item.id)));
  assert.equal(group.gaps.some(gap => /remain unassessed/.test(gap)), false);
  assert.equal(group.owner.acceptance, 'pending');
  assert.equal(group.consumerAcceptance, 'pending');
});

test('Toolkit MultipageComponentStateService source cases map to required Core journey state contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/services/journey/multipage-component-state.service.spec.ts';
  const sourceHash = '2ab98643ac57ed54576eec3b72e44e22dd09080a2677794f3cfc6336fb1969ae';
  const sourceCases = [
    'should be created',
    'should set and get journey collection',
    'should set and get instigator',
    'should get and set the journey state',
    'should reset journey state',
    'should invoke next method of journey',
    'should invoke previous method of journey',
    'should call onFinalNext if journeyCollection is empty',
    'should call next on the first unfinished journey',
    'should call onFinalNext if all journeys are finished',
    'should call onFinalPrevious if journeyCollection is empty',
    'should call previous on the first journey not at start',
    'should call onFinalPrevious if all journeys are at start'
  ];
  const source = ledger.sources.toolkit.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'toolkit-multipage-component-state-parity');
  assert.equal(source?.disposition, 'mapped');
  assert.equal(source?.sourceSpecSha256, sourceHash);
  assert.deepEqual(source?.caseInventory, { active: 13, skipped: 0 });
  assert.deepEqual(source?.scenarios, sourceCases);
  assert.deepEqual(group?.legacy[0].scenarios, sourceCases);
  assert.equal(group?.scenarioMappings.length, 13);
  assert.ok(group?.scenarioMappings.every(item => item.status === 'mapped' && item.core.lane === 'editorUnit'));
  assert.ok(group?.core.every(item => inventory.editorUnit.required.includes(item.id)));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('Toolkit ConvertHrefToRouterService source cases map to required Core Router-link contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/case-editor/services/convert-href-to-router.service.spec.ts';
  const sourceHash = 'a8e0b656ebd5554f84ba11fd97e446d6f7db3286f6199dd4163a5826aaa69a55';
  const sourceCases = [
    'get href markdown link',
    'should call callAngularRouter() without queryParams',
    'should call callAngularRouter() with multiple queryParams',
    'should call callAngularRouter() with single queryParams',
    'should call callAngularRouter() with no queryParams'
  ];
  const expectedCoreIds = [
    'Editor link navigation publishes updated markdown link content through the observable',
    'Editor link navigation preserves the legacy no-query navigation argument',
    'Editor link navigation preserves parsed query parameters',
    'Editor link navigation parses a single query parameter',
    'Editor link navigation treats an empty query delimiter as no query parameters'
  ];
  const source = ledger.sources.toolkit.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'toolkit-convert-href-to-router-parity');
  assert.equal(source?.disposition, 'mapped');
  assert.equal(source?.sourceSpecSha256, sourceHash);
  assert.deepEqual(source?.caseInventory, { active: 5, skipped: 0 });
  assert.deepEqual(source?.scenarios, sourceCases);
  assert.deepEqual(group?.legacy[0].scenarios, sourceCases);
  assert.equal(group?.scenarioMappings.length, 5);
  assert.deepEqual(group?.scenarioMappings.map(item => item.legacy), sourceCases);
  assert.deepEqual(group?.scenarioMappings.map(item => item.core.id), expectedCoreIds);
  assert.ok(group?.scenarioMappings.every(item => item.status === 'mapped' && item.core.lane === 'editorUnit'));
  assert.ok(group?.core.every(item => inventory.editorUnit.required.includes(item.id)));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('Toolkit event-completion state-machine inventory maps behavioral cases and qualifies weak transition checks', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/case-editor/services/event-completion-state-machine.service.spec.ts';
  const sourceHash = 'ccaa37b4ff8a8b41213bf649dfd9a520ef9213d4abd5fabe027f83b53f28c05a';
  const sourceCases = [
    'should initialise state machine',
    'should create states',
    'should add transitions',
    'should perform state task assigned to user',
    'should perform state task assigned to another user',
    'should perform state task assigned to another user with override',
    'should perform state task unassigned',
    'should perform state task completed or cancelled',
    'should add transition for state check taks can be completed',
    'should add transition for state complete event and task',
    'should add transition for state task completed or cancelled',
    'should add transition for state task assigned to another user',
    'should add transition for state task unassigned'
  ];
  const id = 'Event completion state-machine branch contracts creates the six pinned Toolkit event-completion state identifiers';
  const mappedCoreIds = [
    id,
    id,
    'Event completion state-machine branch contracts allows the existing assignee and unknown task states to continue when the session still owns a task',
    'Event completion state-machine branch contracts allows the existing assignee and unknown task states to continue when the session still owns a task',
    'Event completion state-machine branch contracts routes a reassigned task to its warning state unless the user explicitly overrides assignment',
    'Event completion state-machine branch contracts routes a reassigned task to its warning state unless the user explicitly overrides assignment',
    'Event completion state-machine branch contracts allows an unassigned task with task data in client context and records assignment needed',
    'Event completion state-machine branch contracts routes a completed task to the cancelled-task state without permitting completion'
  ];
  const source = ledger.sources.toolkit.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'toolkit-event-completion-state-machine-identifiers');
  assert.equal(source?.disposition, 'mapped');
  assert.equal(source?.sourceSpecSha256, sourceHash);
  assert.deepEqual(source?.caseInventory, { active: 13, skipped: 0 });
  assert.deepEqual(source?.scenarios, sourceCases);
  assert.deepEqual(group?.scenarioMappings.map(item => item.legacy), sourceCases.slice(0, 8));
  assert.deepEqual(group?.scenarioMappings.map(item => item.core.id), mappedCoreIds);
  assert.deepEqual(group?.scenarioMappings.map(item => item.status), ['mapped', 'mapped', 'partial', 'mapped', 'mapped', 'mapped', 'mapped', 'partial']);
  assert.match(group?.gaps[0] ?? '', /#9-#13.*truthiness-only.*do not assert transition registration or outcome/);
  assert.equal(group?.gaps.length, 2);
  assert.ok(group?.core.every(item => inventory.editorUnit.required.includes(item.id)));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('Toolkit CaseHistoryComponent source cases map to exact Core component contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/case-history/case-history.component.spec.ts';
  const sourceHash = 'e0d8fbf71493b1c04eb64d4f4b89f05bceb5094293138fc2febe2933155f6c6b';
  const sourceCases = [
    'should render a case header',
    'should render the correct case details based on show_condition',
    'should render the event details first followed by case details',
    'should render the field labels based on show_condition',
    'should render a row for each rendered field in a given section',
    'should render each simple field label as a table header',
    'should render each compound field without label as a cell spanning 2 columns',
    'should render each field value using FieldReadComponent',
    'should render fields in ascending order',
    'should render case history sections in ascending order of tabs'
  ];
  const completeViewId = 'Migrated CaseHistoryComponent forwards the complete case view to the case header';
  const tabsId = 'Migrated CaseHistoryComponent renders tabs and fields in ascending order while omitting tabs and compound fields that fail their conditions';
  const detailsId = 'Migrated CaseHistoryComponent keeps history empty while loading, then renders event details and the case header';
  const inputEventId = 'Migrated CaseHistoryComponent uses the input event ID when the route has no event parameter and renders an empty case-history section';
  const expectedCoreIds = [completeViewId, tabsId, detailsId, tabsId, tabsId, tabsId, tabsId, tabsId, tabsId, tabsId];
  const source = ledger.sources.toolkit.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'toolkit-case-history-component-parity');
  assert.equal(source?.disposition, 'mapped');
  assert.equal(source?.sourceSpecSha256, sourceHash);
  assert.deepEqual(source?.caseInventory, { active: 10, skipped: 0 });
  assert.deepEqual(source?.scenarios, sourceCases);
  assert.deepEqual(group?.legacy[0].scenarios, sourceCases);
  assert.deepEqual(group?.scenarioMappings.map(item => item.legacy), sourceCases);
  assert.deepEqual(group?.scenarioMappings.map(item => item.core.id), expectedCoreIds);
  assert.ok(group?.scenarioMappings.every(item => item.status === 'mapped' && item.core.lane === 'editorUnit'));
  assert.ok(group?.core.every(item => inventory.editorUnit.required.includes(item.id)));
  assert.ok(inventory.editorUnit.required.includes(inputEventId));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('Toolkit CaseFileViewField source cases map individually to required Core contracts with additive status coverage explicit', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/case-file-view/case-file-view-field.component.spec.ts';
  const sourceHash = '9a9f84f6699dc44d615e5b4291b5cfcd748a854f1b61d3dbf9fc27aa0ec07ac8';
  const source = ledger.sources.toolkit.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'toolkit-case-file-view-field-parity');
  const mappings = group?.scenarioMappings ?? [];

  assert.equal(source?.disposition, 'mapped');
  assert.equal(source?.sourceSpecSha256, sourceHash);
  assert.deepEqual(source?.caseInventory, { active: 22, skipped: 0 });
  assert.equal(source?.scenarios.length, 22);
  assert.deepEqual(mappings.map(item => item.legacy), source?.scenarios);
  assert.ok(mappings.every(item => item.status === 'mapped'));
  assert.ok(mappings.every(item => item.core.lane === 'editorUnit' || item.core.lane === 'editorDrivers'));
  for (const item of group.core) {
    if (item.lane === 'editorUnit') assert.ok(inventory.editorUnit.required.includes(item.id), `missing Editor contract: ${item.id}`);
    if (item.lane === 'editorDrivers') assert.ok(inventory.editorDrivers.required.some(required =>
      required.projectName === item.id.projectName && required.title === item.id.title && required.file === item.id.file
    ), `missing browser contract: ${item.id.title}`);
  }
  assert.ok(group.gaps.some(gap => /unknown-status coverage only exercises the generic fallback at 500/i.test(gap)));
  const currentSourceHash = 'cd118dad1e5286f1b514e8c9a896558c97841da0179ec2f44c8da6494e170eea';
  const currentSource = group.legacy.find(item => item.path === path && item.sourceSpecSha256 === currentSourceHash);
  assert.equal(currentSource?.runner,
    'CCD Toolkit Angular/Jasmine source at current master b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc');
  assert.deepEqual(currentSource?.caseInventory, { active: 24, skipped: 0 });
  assert.deepEqual(currentSource?.caseMappings.map(item => [item.sourceScenario, item.coreIds, item.status]), [
    ['should render and configure the media viewer', ['opens a selected PDF in the media viewer and exposes its document actions'], 'mapped'],
    ['should not render the media viewer without a document', [
      { projectName: 'chromium', title: 'renders an empty case-file shell when no categories or documents are returned', file: 'tests/editor/file-view-read.spec.mjs' }
    ], 'mapped']
  ]);
  assert.match(currentSource.caseMappings[0].note,
    /source URL, filename, content type, toolbar visibility and case ID/);
  assert.equal(group.owner.acceptance, 'pending');
  assert.equal(group.consumerAcceptance, 'pending');
});

test('Toolkit case-file folder menu source assertions map to rendered Core overlay contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const expected = [
    [
      'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/case-file-view/components/case-file-view-folder/case-file-view-folder-toggle/case-file-view-folder-toggle.component.spec.ts',
      'b8a50263f34d620116f1a17c810359909514581b3d06578cc3741c1985300495',
      2,
      ['should emit expandAll event when Expand All action is triggered', 'should emit collapseAll event when Collapse All action is triggered']
    ],
    [
      'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/case-file-view/components/shared/case-file-view-overlay-menu/case-file-view-overlay-menu.component.spec.ts',
      '96a17bf96eda766f0e07b492575970a1ff4febbab36ef38d907a9cfb57323706',
      7,
      [
        'should create',
        'should display title if it exists',
        'should display all menuItems',
        'should call actionFn and close on clicking one of the buttons',
        'should set isOpen to false and emit isOpenChange false when calling closeOverlay',
        'should toggle isOpen from false to true',
        'should toggle isOpen from true to false'
      ]
    ]
  ];
  const group = ledger.groups.find(item => item.id === 'toolkit-case-file-view-folder-menu');
  const sources = ledger.sources.toolkit.testFiles.filter(item => expected.some(([path]) => path === item.path));
  const mappings = group?.scenarioMappings ?? [];

  assert.equal(ledger.sources.toolkit.revision, '64356ad3baa57f6dbb5b40bd946eda80317e2f8a');
  assert.equal(sources.length, expected.length);
  assert.deepEqual(sources.map(item => [item.path, item.sourceSpecSha256, item.caseInventory.active, item.scenarios]),
    expected.map(([path, hash, active, scenarios]) => [path, hash, active, scenarios]));
  assert.ok(sources.every(item => item.disposition === 'mapped' && item.caseInventory.skipped === 0));
  assert.deepEqual(group?.legacy.map(item => [item.path, item.sourceSpecSha256, item.caseInventory.active, item.scenarios]), expected);
  assert.equal(mappings.length, 9);
  assert.ok(mappings.every(item => item.status === 'mapped' && item.core.lane === 'editorUnit'));
  assert.ok(group?.core.every(item => inventory.editorUnit.required.includes(item.id)));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
  assert.ok(group?.gaps.some(gap => /Manage Cases route|deployed accessibility acceptance/i.test(gap)));
});

test('Toolkit linked-cases inventory preserves pinned source counts and assertion-accurate Core mappings', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'toolkit-linked-cases-editor-parity');
  const expected = [
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/linked-cases/components/before-you-start/before-you-start.component.spec.ts', '15142c75bc4e36b8a9f791d378cad6ddcdf7a4c67f38287a90bc40e2117fb70e', 8, 0],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/linked-cases/components/check-your-answers/check-your-answers.component.spec.ts', '8e61d134db91a3af73a3cbb1e1695154c1c0fa0121cc96923fc061e1e6aaf587', 10, 0],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/linked-cases/components/link-cases/link-cases.component.spec.ts', 'b38a6f305a42ad1673545323f49e446caabfbac4a65aea5047890c54036f773b', 14, 0],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/linked-cases/components/linked-cases-table/linked-cases-from-table.component.spec.ts', '212633bb4c92cbb9e6faf83a4f5e42d107602d008a30af8a9a1e14c234f3e0b1', 10, 0],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/linked-cases/components/linked-cases-table/linked-cases-to-table.component.spec.ts', '631d20dd778cc5eec3c9d52cb279891d5cf8b284e9af43339856ee712c2cd9da', 9, 1],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/linked-cases/components/no-linked-cases/no-linked-cases.component.spec.ts', '788789c634ea15401969ad2e09d72bde10f1015d9eca5a24b1541d51863e5ef6', 2, 0],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/linked-cases/components/unlink-cases/unlink-cases.component.spec.ts', '89bac82df84caba65fdcebbbc0ea389efba1da0f2df2c613692e63f5d974ea27', 11, 0],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/linked-cases/read-linked-cases-field.component.spec.ts', '6c2d819b548aa43c4541f83cfe092e4ffa1b54904fc9c192844249cdd2291ba5', 2, 0],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/linked-cases/services/linked-service.spec.ts', 'f1e434a55e29f3ff8749aae41e23c219b862909230aae7c6231bdcafc3a1196b', 4, 0],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/linked-cases/utils/validators.utils.spec.ts', 'e6c7891dc6941eb55e07a258c00bd5617351a0c7a31b656d73f0dfe0b9217129', 3, 0]
  ];
  assert.equal(ledger.sources.toolkit.revision, '64356ad3baa57f6dbb5b40bd946eda80317e2f8a');
  assert.equal(group?.legacy.length, expected.length);
  assert.deepEqual(group?.legacy.map(item => [item.path, item.sourceSpecSha256, item.caseInventory.active, item.caseInventory.skipped]), expected);
  assert.equal(group?.legacy.reduce((total, item) => total + item.caseInventory.active, 0), 73);
  assert.equal(group?.legacy.reduce((total, item) => total + item.caseInventory.skipped, 0), 1);
  const skipped = group?.legacy.find(item => item.caseInventory.skipped === 1);
  assert.deepEqual(skipped?.skippedScenarios, ['should find atleast one casename missing a tag in the table']);
  const mapped = [];
  for (const source of group?.legacy ?? []) {
    assert.deepEqual(source.caseMappings.map(item => item.sourceScenario), source.scenarios, `${source.path}: source mapping order`);
    for (const item of source.caseMappings) {
      assert.ok(['mapped', 'partial', 'gap', 'unmapped'].includes(item.status), `${source.path}: ${item.sourceScenario}`);
      assert.ok(Array.isArray(item.coreIds) && Array.isArray(item.coreDrivers), `${source.path}: explicit Core references`);
      if (item.status === 'gap') assert.deepEqual([item.coreIds, item.coreDrivers], [[], []], `${source.path}: uncovered scenario has no claimed contracts`);
      assert.ok(item.status !== 'mapped' || item.coreIds.length + item.coreDrivers.length > 0, `${source.path}: mapped scenario has evidence`);
      for (const id of item.coreIds) assert.ok(inventory.editorUnit.required.includes(id), `${source.path}: unknown Editor unit contract ${id}`);
      for (const title of item.coreDrivers) assert.ok(inventory.editorDrivers.required.some(required => required.title === title), `${source.path}: unknown Editor driver ${title}`);
      mapped.push(...item.coreIds.map(id => ({ lane: 'editorUnit', id })), ...item.coreDrivers.map(title => ({ lane: 'editorDrivers', id: { projectName: 'chromium', title, file: 'tests/editor/runner.spec.mjs' } })));
    }
  }
  const unique = new Map(mapped.map(item => [JSON.stringify(item), item]));
  assert.deepEqual(new Map((group?.core ?? []).map(item => [JSON.stringify(item), item])), unique, 'group Core inventory contains only directly referenced contracts');
  for (const item of group?.core ?? []) {
    if (item.lane === 'editorUnit') assert.ok(inventory.editorUnit.required.includes(item.id), `missing Editor contract: ${item.id}`);
    if (item.lane === 'editorDrivers') assert.ok(inventory.editorDrivers.required.some(required =>
      required.projectName === item.id.projectName && required.title === item.id.title && required.file === item.id.file
    ), `missing browser contract: ${item.id.title}`);
  }
  assert.ok(group?.gaps.some(gap => /skipped third-party missing-tag scenario remains skipped/i.test(gap)));
  const service = group?.legacy.find(source => source.path.endsWith('/linked-service.spec.ts'));
  for (const scenario of ['should return case name', 'should return case name as case name missing']) {
    const mapping = service?.caseMappings.find(item => item.sourceScenario === scenario);
    assert.deepEqual([mapping?.status, mapping?.coreIds], ['mapped', [
      'LinkedCasesService migration contract uses the last case name found and retains the missing-name fallback'
    ]], `${scenario}: public CaseView name result`);
  }
  const reset = service?.caseMappings.find(item => item.sourceScenario === 'should reset linked case data');
  assert.deepEqual([reset?.status, reset?.coreIds], ['mapped', [
    'LinkedCasesService migration contract groups case references and resets journey state'
  ]], 'reset linked case data: all source state fields');
  const linkCases = group?.legacy.find(source => source.path.endsWith('/link-cases/link-cases.component.spec.ts'));
  const caseNumberError = linkCases?.caseMappings.find(item => item.sourceScenario === 'should create UI with the case number error message ');
  assert.deepEqual([caseNumberError?.status, caseNumberError?.coreIds], ['mapped', [
    'Linked case reasons migration contract keeps the case-number error visible on submit without looking up an invalid reference'
  ]]);
  for (const scenario of [
    'should call super next method when errorMessages length is 0',
    'should not call super next method when errorMessages length is not 0'
  ]) {
    const mapping = linkCases?.caseMappings.find(item => item.sourceScenario === scenario);
    assert.deepEqual([mapping?.status, mapping?.coreIds], ['mapped', [
      'Linked case reasons migration contract keeps a direct Next action on the current page until the selection exists'
    ]]);
  }
  const fromTable = group?.legacy.find(source => source.path.endsWith('/linked-cases-from-table.component.spec.ts'));
  const mappedFromTable = [
    { scenario: 'should have called getLinkedCases', id: 'Linked cases from read table migration contract maps server fields and supplies the missing case-name fallback' },
    ...[
      'should return the last 4 digits of the case reference',
      'should return true for CASE_PROGRESS_REASON_CODE',
      'should return true for CASE_CONSOLIDATED_REASON_CODE',
      'should return false for any other reason code'
    ].map(scenario => ({ scenario, id: 'Linked cases from read table migration contract exposes the short case reference, lead reasons, and show-hide toggle' }))
  ];
  for (const { scenario, id } of mappedFromTable) {
    const mapping = fromTable?.caseMappings.find(item => item.sourceScenario === scenario);
    assert.deepEqual([mapping?.status, mapping?.coreIds], ['mapped', [id]], `${scenario}: direct Core assertion`);
  }
  const fromTableCreate = fromTable?.caseMappings.find(item => item.sourceScenario === 'should create component');
  assert.deepEqual([fromTableCreate?.status, fromTableCreate?.coreIds], ['partial', [
    'Linked cases from read table migration contract exposes the short case reference, lead reasons, and show-hide toggle'
  ]]);
  assert.ok(!group?.gaps.some(gap => gap.includes('should call super.next when errorMessages length is not 0')));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('CommonLib remaining accessibility states map every pinned scenario and retain scanner parity gaps', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const contracts = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const featureMap = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  const path = 'e2e/accessibility/remaining-states.spec.ts';
  const hash = '2e8817b6a504760b4973f63c57282f4fb8a8d2681b59d222c0d9df256b9925d8';
  const scenarios = [
    'remaining terms states expose the selected content in the browser accessibility tree',
    'form-group wrapper exposes its group name, descriptions and keyboard target',
    'direct SearchWorkType exposes options and a keyboard selection contract',
    'validator states retain semantic headings and keyboard-accessible transitions',
    'session dialog exposes a modal dialog and accepts keyboard focus'
  ];
  const group = ledger.groups.find(item => item.id === 'common-accessibility-remaining-states');
  const sourceInventory = ledger.sources.common.testFiles.find(item => item.path === path);
  const source = group?.legacy.find(item => item.path === path);

  assert.equal(sourceInventory?.disposition, 'mapped');
  assert.equal(sourceInventory?.sourceSpecSha256, hash);
  assert.deepEqual(sourceInventory?.caseInventory, { active: 5, skipped: 0 });
  assert.equal(source?.sourceSpecSha256, hash);
  assert.deepEqual(source?.caseInventory, { active: 5, skipped: 0 });
  assert.deepEqual(source?.scenarios, scenarios);
  assert.deepEqual(source?.caseMappings.map(mapping => mapping.sourceScenario), scenarios);
  assert.ok(source?.caseMappings.every(mapping => mapping.status === 'partial' && mapping.coreIds.length > 0));

  const groupCoreIds = new Set(group?.core.map(item => typeof item.id === 'string' ? item.id : item.id.title));
  for (const mapping of source?.caseMappings ?? []) {
    for (const id of mapping.coreIds) assert.ok(groupCoreIds.has(id), `${mapping.sourceScenario}: mapped Core ID is listed`);
  }
  for (const item of group?.core ?? []) {
    if (item.lane === 'browser') {
      assert.ok(contracts.browser.required.some(testCase => testCase.projectName === item.id.projectName && testCase.title === item.id.title && testCase.file === item.id.file), `required browser case exists: ${item.id.title}`);
    }
  }
  assert.ok(featureMap.features.find(item => item.feature === 'validation')?.contracts.browser.some(item => item.title === 'validator states retain semantic headings and keyboard-accessible transitions'));
  assert.ok(group?.gaps.some(gap => /WAVE-like and screen-reader-like/.test(gap)));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('CommonLib additional coverage pins all eight source cases and locks the control parity mappings', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const contracts = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const featureMap = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  const path = 'e2e/src/additional-coverage.spec.ts';
  const hash = '6e1073510571cde2fcd9a31005cc8e1cf3a3d519bffc428d4454f5c369935122';
  const scenarios = [
    ['renders the page wrapper content and follows its back link', 'full', ['page wrapper renders its translated shell and projected content']],
    ['removes the page wrapper heading, caption and back link when inputs are cleared', 'full', ['page wrapper omits unset shell elements and passes a scoped accessibility scan']],
    ['selects each radio option and updates the parent form value', 'full', ['standalone radios update the parent form value']],
    ['renders and clears the radio group error with its fieldset association', 'full', ['radio errors use the fieldset association and clear with the error state']],
    ['renders the standalone checkbox label and returns its parent value to false with Space', 'full', ['standalone checkbox exposes optional label and hint and returns false with Space']],
    ['preserves disabled checkbox and radio values and allows edits after re-enabling', 'full', ['disabled checkbox and radio values persist and controls remain editable after re-enabling']],
    ['renders the organisation accessibility statement with service links and contact details', 'full', ['accessibility statement selects the application context and exposes service links']],
    ['renders the Manage Cases accessibility variant with the staff guidance', 'full', ['accessibility statement selects the application context and exposes service links']]
  ];
  const group = ledger.groups.find(item => item.id === 'commonlib-additional-coverage-controls');
  const sourceInventory = ledger.sources.common.testFiles.find(item => item.path === path);
  const source = group?.legacy.find(item => item.path === path);

  assert.equal(sourceInventory?.disposition, 'mapped');
  assert.equal(sourceInventory?.sourceSpecSha256, hash);
  assert.deepEqual(sourceInventory?.caseInventory, { active: 8, skipped: 0 });
  assert.equal(source?.sourceSpecSha256, hash);
  assert.deepEqual(source?.caseInventory, { active: 8, skipped: 0 });
  assert.deepEqual(source?.caseMappings.map(mapping => [mapping.sourceScenario, mapping.status, mapping.coreIds]), scenarios);
  assert.equal(group?.disposition, 'redesign');
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');

  const groupCoreIds = new Set(group?.core.map(item => typeof item.id === 'string' ? item.id : item.id.title));
  for (const [, , coreIds] of scenarios) {
    for (const coreId of coreIds) assert.ok(groupCoreIds.has(coreId), `mapped Core ID is listed: ${coreId}`);
  }
  for (const item of group?.core ?? []) {
    if (item.lane !== 'browser') continue;
    const required = contracts.browser.required.some(testCase => testCase.projectName === item.id.projectName && testCase.title === item.id.title && testCase.file === item.id.file);
    assert.ok(required, `required browser case exists: ${item.id.title}`);
  }
  const mappedTitles = new Set(featureMap.features.flatMap(feature => (feature.contracts?.browser ?? []).map(item => item.title)));
  for (const [, , coreIds] of scenarios) {
    for (const coreId of coreIds) assert.ok(mappedTitles.has(coreId), `feature evidence entry exists: ${coreId}`);
  }
  assert.ok(!group?.gaps.some(gap => /caption absence|EASS target|exact accessibility-statement content/.test(gap)));
  assert.ok(group?.gaps.some(gap => /synthetic/.test(gap)));
  assert.ok(group?.legacy[0].caseMappings.every(mapping => mapping.status === 'full'));
});

test('CommonLib coverage UserSelect cases 13–16 map to required rendered Core contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const contracts = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const featureMap = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  const path = 'e2e/src/coverage.spec.ts';
  const hash = '5548a56bc08221876b55876667f3d236b1c7a89403f09cf4a2aebe5584acd562';
  const expected = [
    ['filters and selects a user by name', 'CommonLib user selection selects a matching user by name and renders the selected email'],
    ['clears the selection when the input is emptied', 'CommonLib user selection clears the selected user when the input is emptied'],
    ['does not offer unrelated users for an unmatched query', 'CommonLib user selection offers no users for an unmatched query'],
    ['selects the filtered user with keyboard actions', 'CommonLib user selection selects the filtered user with keyboard actions']
  ];
  const group = ledger.groups.find(item => item.id === 'commonlib-coverage-spec-parity');
  const sourceRecord = ledger.sources.common.testFiles.find(item => item.path === path);
  const source = group?.legacy.find(item => item.path === path);
  const mappings = source?.caseMappings ?? [];
  const summaryMappings = group?.scenarioMappings ?? [];

  assert.equal(sourceRecord?.sourceSpecSha256, hash);
  assert.deepEqual(sourceRecord?.caseInventory, { active: 22, skipped: 0 });
  assert.equal(source?.runner, 'Pinned CommonLib Playwright suite at 880125eec3a561ba5e4938a4fed8a6077688fb0e');
  assert.equal(source?.sourceSpecSha256, hash);
  assert.deepEqual(source?.caseInventory, { active: 22, skipped: 0 });
  for (const [title, coreTitle] of expected) {
    const mapping = mappings.find(item => item.sourceScenario === title);
    assert.equal(mapping?.sourcePath, path);
    assert.equal(mapping?.sourceCommit, '880125eec3a561ba5e4938a4fed8a6077688fb0e');
    assert.equal(mapping?.status, 'full', `source case is fully rendered: ${title}`);
    assert.deepEqual(mapping?.coreIds, [coreTitle]);
    const summary = summaryMappings.find(item => item.legacy === title);
    assert.equal(summary?.sourcePath, path);
    assert.equal(summary?.sourceCommit, '880125eec3a561ba5e4938a4fed8a6077688fb0e');
    assert.equal(summary?.coverage, 'full');
    assert.equal(summary?.core.id, coreTitle);
    assert.ok(group?.core.some(item => item.lane === 'browser' && item.id.title === coreTitle && item.id.file === 'tests/browser/user-select/user-select.spec.mjs'));
    assert.ok(contracts.browser.required.some(item => item.projectName === 'chromium' && item.title === coreTitle && item.feature === 'user-select' && item.file === 'tests/browser/user-select/user-select.spec.mjs'));
    assert.ok(featureMap.features.find(item => item.feature === 'CommonLib UserSelect rendered behavior')?.contracts.browser.some(item => item.title === coreTitle));
  }
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('CommonLib coverage cases 7, 9–12, 17, 20 and 22 map to required rendered Core contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const contracts = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const featureMap = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  const path = 'e2e/src/coverage.spec.ts';
  const hash = '5548a56bc08221876b55876667f3d236b1c7a89403f09cf4a2aebe5584acd562';
  const sourceCommit = '880125eec3a561ba5e4938a4fed8a6077688fb0e';
  const expected = [
    ['moves forward and back through emitted page events', 'generic pagination preserves null events and exposes keyboard-operable page actions', 'pagination', 'tests/browser/pagination/pagination.spec.mjs'],
    ['restores the next link after leaving the final page', 'generic pagination restores next navigation after leaving the final page', 'pagination', 'tests/browser/pagination/pagination.spec.mjs'],
    ['accepts analytics cookies and hides the banner after reload', 'accepting analytics consent stores it for a year and enables opted-in Dynatrace after consent', 'cookie-banner', 'tests/browser/cookie-banner/cookie-banner.spec.mjs'],
    ['rejects analytics cookies and hides the banner after reload', 'rejecting analytics consent persists false and does not enable Dynatrace', 'cookie-banner', 'tests/browser/cookie-banner/cookie-banner.spec.mjs'],
    ['renders the cookie choice region and policy link before a decision', 'cookie consent banner has a translated accessible name and a working details link', 'cookie-banner', 'tests/browser/cookie-banner/cookie-banner.spec.mjs'],
    ['emits confirmation when the user accepts the terms', 'terms confirmation keeps its translation, review link and confirm event contract', 'terms-confirmation', 'tests/browser/terms-confirmation/terms-confirmation.spec.mjs'],
    ['renders success and warning banners with distinct messages', 'success and warning banners render distinct messages and assistive labels', 'ui-primitives', 'tests/browser/primitives/primitives.spec.mjs'],
    ['presents the dialog and projected timeout content', 'CommonLib coverage session dialog presents the source timeout content and offset', 'session-dialog', 'tests/browser/session-dialog/session-dialog.spec.mjs']
  ];
  const group = ledger.groups.find(item => item.id === 'commonlib-coverage-spec-parity');
  const sourceRecord = ledger.sources.common.testFiles.find(item => item.path === path);
  const source = group?.legacy.find(item => item.path === path);

  assert.equal(sourceRecord?.sourceSpecSha256, hash);
  assert.deepEqual(sourceRecord?.caseInventory, { active: 22, skipped: 0 });
  assert.equal(source?.sourceSpecSha256, hash);
  assert.deepEqual(source?.caseInventory, { active: 22, skipped: 0 });
  for (const [sourceTitle, coreTitle, feature, file] of expected) {
    const mapping = source?.caseMappings.find(item => item.sourceScenario === sourceTitle);
    assert.equal(mapping?.sourcePath, path);
    assert.equal(mapping?.sourceCommit, sourceCommit);
    assert.equal(mapping?.status, 'full', `source case is fully rendered: ${sourceTitle}`);
    assert.deepEqual(mapping?.coreIds, [coreTitle]);
    const summary = group?.scenarioMappings.find(item => item.legacy === sourceTitle);
    assert.equal(summary?.sourcePath, path);
    assert.equal(summary?.sourceCommit, sourceCommit);
    assert.equal(summary?.coverage, 'full');
    assert.equal(summary?.core.id, coreTitle);
    assert.ok(group?.core.some(item => item.lane === 'browser' && item.id.title === coreTitle && item.id.file === file));
    assert.ok(contracts.browser.required.some(item => item.projectName === 'chromium' && item.title === coreTitle && item.feature === feature && item.file === file));
    const mappedFeature = featureMap.features.find(item => item.contracts?.browser?.some(contract => contract.title === coreTitle));
    assert.ok(mappedFeature?.contracts.browser.some(item => item.title === coreTitle));
  }
  assert.ok(source?.caseMappings.every(mapping => mapping.status === 'full'));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('Toolkit DateInput maps its pinned non-ID assertions with null display gaps explicit', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const inventory = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'toolkit-date-input-component-parity');
  const legacy = group?.legacy[0];
  const idGroup = ledger.groups.find(item => item.id === 'toolkit-date-input-id-contract');
  assert.equal(legacy?.sourceSpecSha256, 'ae2e869b3569de938885325debc6f1dcb456f798ab03b9639845d37e7765ba47');
  assert.deepEqual(legacy?.caseInventory, { active: 24, skipped: 0 });
  const expectedMappings = [
    ['should initialize displayHour, displayMinute, displaySecond, hour, minute, and second if mandatory and isDateTime are true', ['Toolkit date input initializes time parts only when mandatory and date-time are both enabled'], 'mapped'],
    ['should not initialize displayHour, displayMinute, displaySecond, hour, minute, and second if mandatory or isDateTime are false', ['Toolkit date input initializes time parts only when mandatory and date-time are both enabled'], 'mapped'],
    ['should verify day, month, year value from date', ['Toolkit date input displays exact date parts from valid and malformed initial values'], 'mapped'],
    ['should verify day, month, year value from date', ['Toolkit date input displays exact date parts from valid and malformed initial values'], 'mapped'],
    ['should be valid when the date is in correct format', ['Editor date input legacy contracts Toolkit DateInput accepts the pinned 1900 boundary and rejects years outside its supported range'], 'mapped'],
    ['should be valid when the date is in correct format after 1900', ['Editor date input legacy contracts Toolkit DateInput accepts the pinned 1900 boundary and rejects years outside its supported range', 'Toolkit date input renders the supported year bounds in the actual form'], 'mapped'],
    ['should be invalid when the date is before 1900', ['Editor date input legacy contracts Toolkit DateInput accepts the pinned 1900 boundary and rejects years outside its supported range', 'Toolkit date input renders the supported year bounds in the actual form'], 'mapped'],
    ['should be invalid when the date is after 2099', ['Editor date input legacy contracts Toolkit DateInput accepts the pinned 1900 boundary and rejects years outside its supported range', 'Toolkit date input renders the supported year bounds in the actual form'], 'mapped'],
    ['should be invalid when invalid date pattern', ['Editor date input legacy contracts Toolkit DateInput accepts the pinned 1900 boundary and rejects years outside its supported range'], 'mapped'],
    ['should not valid when empty string and mandatory', ['Editor date input legacy contracts Toolkit DateInput distinguishes optional null from mandatory null validation'], 'mapped'],
    ['should be valid when null', ['Editor date input legacy contracts Toolkit DateInput distinguishes optional null from mandatory null validation'], 'mapped'],
    ['should not valid when null and mandatory', ['Editor date input legacy contracts Toolkit DateInput distinguishes optional null from mandatory null validation'], 'mapped'],
    ['day input should valid for a string value', ['Toolkit date input renders string and cleared day, month and year values'], 'mapped'],
    ['day input should null for a null value', ['Toolkit date input renders string and cleared day, month and year values'], 'partial-subscenario'],
    ['month input should valid for a string value', ['Toolkit date input renders string and cleared day, month and year values'], 'mapped'],
    ['month input should null for a null value', ['Toolkit date input renders string and cleared day, month and year values'], 'partial-subscenario'],
    ['year input should null for a null value', ['Toolkit date input renders string and cleared day, month and year values'], 'mapped'],
    ['year input should null for a null value', ['Toolkit date input renders string and cleared day, month and year values'], 'partial-subscenario'],
  ];
  assert.deepEqual(legacy?.scenarios, expectedMappings.map(([scenario]) => scenario));
  assert.deepEqual(legacy?.caseMappings.map(({ sourceScenario, coreIds, status }) => [sourceScenario, coreIds, status]), expectedMappings);
  assert.ok(legacy?.caseMappings.filter(item => item.status === 'partial-subscenario').every(item => /do not assign displayDay\/displayMonth\/displayYear/.test(item.note)));
  for (const ref of group?.core ?? []) {
    if (ref.lane === 'browser') assert.ok(inventory.browser.required.some(item => item.title === ref.id.title && item.file === ref.id.file));
    if (ref.lane === 'editorUnit') assert.ok(inventory.editorUnit.required.includes(ref.id));
  }
  assert.equal(idGroup?.legacy[0].scenarios.length, 6);
  assert.ok(idGroup?.gaps.some(gap => /other 18 active assertions are tracked in toolkit-date-input-component-parity/.test(gap)));
});

test('Toolkit CaseEventTrigger crosswalk accounts for each source assertion and preserves its redesign gaps', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const inventory = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const sourcePath = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/case-viewer/case-event-trigger/case-event-trigger.component.spec.ts';
  const sourceHash = 'a2913e0843c2e9a274dfe7292aadf15f218cefbdcdc2084438bc4f9b0fa2d02a';
  const revision = ledger.sources.toolkit.revision;
  const source = ledger.sources.toolkit.testFiles.find(item => item.path === sourcePath);
  const group = ledger.groups.find(item => item.id === 'toolkit-case-event-trigger-validation-navigation');
  const legacy = group?.legacy.find(item => item.path === sourcePath);
  const scenarios = [
    'should edit case with sanitised data when form submitted',
    'should edit case with sanitised data when form validated',
    'should navigate to case view upon successful event creation',
    'should alert success message after navigation upon successful event creation',
    'should alert success message after navigation upon successful event creation and call back',
    'should alert warning message after task completion error available and set to true in session storage',
    'should alert warning message after navigation upon successful event creation but incomplete call back',
    'should verify cancel navigate to the correct url',
    'should bypass validation if the eventTrigger case fields contain a FlagLauncher field',
    'should not bypass validation if the eventTrigger case fields do not contain a FlagLauncher field',
    'should not bypass validation if the eventTrigger has no case fields',
    'should not bypass validation if the eventTrigger is falsy',
    'should cancel navigate to linked cases tab',
    'should call unregisterStoredSpinner if there is a stored spinnter',
    'cancel should navigate to url with fragment if previousUrl contains #',
    'getNavigationUrl should transform url if it matches /case-details/:id'
  ];
  const expectedMappings = [
    [scenarios[0], 'mapped', ['Case event lifecycle delegates event writes and validation, bypassing FlagLauncher fields']],
    [scenarios[1], 'mapped', ['Case event lifecycle delegates event writes and validation, bypassing FlagLauncher fields']],
    [scenarios[2], 'mapped', ['Case event lifecycle navigates to the parent case after a successful event submission']],
    [scenarios[3], 'mapped', [
      'Case event lifecycle navigates to the parent case after a successful event submission',
      'Case event lifecycle reports task-completion, incomplete callback and successful outcomes'
    ]],
    [scenarios[4], 'mapped', ['Case event lifecycle reports task-completion, incomplete callback and successful outcomes']],
    [scenarios[5], 'mapped', ['Case event lifecycle reports task-completion, incomplete callback and successful outcomes']],
    [scenarios[6], 'mapped', ['Case event lifecycle reports task-completion, incomplete callback and successful outcomes']],
    [scenarios[7], 'mapped', ['Case event lifecycle preserves prior query parameters and fragments when cancelling an event']],
    [scenarios[8], 'mapped', ['Case event lifecycle delegates event writes and validation, bypassing FlagLauncher fields']],
    [scenarios[9], 'mapped', ['Case event lifecycle delegates event writes and validation, bypassing FlagLauncher fields']],
    [scenarios[10], 'mapped', ['Case event lifecycle validates the case when the event trigger has no case fields']],
    [scenarios[11], 'mapped', ['Case event lifecycle validates the case when the event trigger is absent']],
    [scenarios[12], 'unmapped', []],
    [scenarios[13], 'unmapped', []],
    [scenarios[14], 'mapped', ['Case event lifecycle preserves prior query parameters and fragments when cancelling an event']],
    [scenarios[15], 'mapped', ['Case event lifecycle preserves prior query parameters and fragments when cancelling an event']]
  ];
  const contractIds = [
    'Case event lifecycle delegates event writes and validation, bypassing FlagLauncher fields',
    'Case event lifecycle navigates to the parent case after a successful event submission',
    'Case event lifecycle reports task-completion, incomplete callback and successful outcomes',
    'Case event lifecycle preserves prior query parameters and fragments when cancelling an event',
    'Case event lifecycle validates the case when the event trigger has no case fields',
    'Case event lifecycle validates the case when the event trigger is absent'
  ];
  assert.equal(source?.sourceSpecSha256, sourceHash);
  assert.equal(source?.caseInventory?.active, scenarios.length);
  assert.equal(legacy?.sourceSpecSha256, sourceHash);
  assert.deepEqual(legacy?.caseInventory, { active: 16, skipped: 0 });
  assert.match(legacy?.runner ?? '', new RegExp(revision));
  assert.deepEqual(legacy?.scenarios, scenarios);
  assert.deepEqual(
    legacy?.caseMappings.map(({ sourceScenario, status, coreIds }) => [sourceScenario, status, coreIds]),
    expectedMappings
  );
  for (const item of legacy?.caseMappings ?? []) {
    assert.ok(['mapped', 'unmapped'].includes(item.status), item.sourceScenario);
    if (item.status === 'unmapped') assert.deepEqual(item.coreIds, [], item.sourceScenario);
    for (const id of item.coreIds) {
      assert.ok(contractIds.includes(id), `${item.sourceScenario}: unexpected Core contract ${id}`);
      assert.ok(group?.core.some(contract => contract.id === id), `${item.sourceScenario}: missing group contract ${id}`);
      assert.ok(inventory.editorUnit.required.includes(id), `${item.sourceScenario}: unregistered Core contract ${id}`);
    }
  }
  assert.ok(legacy?.caseMappings.find(item => item.sourceScenario === scenarios[0])?.note.includes('DTO forwarding'));
  assert.ok(legacy?.caseMappings.find(item => item.sourceScenario === scenarios[4])?.coreIds.includes(contractIds[2]));
  assert.ok(legacy?.caseMappings.find(item => item.sourceScenario === scenarios[12])?.note.match(/router\.url.*not read/i));
  assert.ok(legacy?.caseMappings.find(item => item.sourceScenario === scenarios[13])?.note.match(/redesign.*owner/i));
  assert.ok(group?.gaps.some(gap => /linked-cases.*duplicate|duplicate.*linked-cases/i.test(gap)));
  assert.ok(group?.gaps.some(gap => /shared-spinner.*owner/i.test(gap)));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('Toolkit DatePipe parity maps exact current-runtime cases and retains portability gaps', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const sourcePath = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/utils/date.pipe.spec.ts';
  const source = ledger.sources.toolkit.testFiles.find(item => item.path === sourcePath);
  const group = ledger.groups.find(item => item.id === 'toolkit-date-pipe-formatting-parity');
  const legacy = group?.legacy.find(item => item.path === sourcePath);
  const featureMap = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  const revision = '64356ad3baa57f6dbb5b40bd946eda80317e2f8a';
  const sourceHash = 'ce1a9db4cb51f4e33291ff5fd9bd379d56318ae431168c3e509fe61bb43fa3b9';
  const scenarios = [
    'should render correct date if UTC date in yyyy-mm-dd format',
    'should render correct date if UTC date in yyyy-mm-ddZ format',
    'should render correct date if UTC date in yyyy-mm-dd format and format is short',
    'should render yyyy-mm-dd only if UTC date in incomplete yyyy-mm-ddThh:mm:ss format with hh only',
    'should render yyyy-mm-dd only if UTC date in incomplete yyyy-mm-ddThh:mm:ss format with hh and mm only',
    'should render correct date if UTC date in yyyy-mm-ddThh:mm:ss AM format',
    'should render correct date if UTC date in yyyy-mm-ddThh:mm:ss noon format',
    'should render correct date if UTC date in yyyy-mm-ddThh:mm:ss PM format',
    'should render correct date if UTC date in yyyy-mm-ddThh:mm:ss midnight format',
    'should render correct date if UTC date in yyyy-mm-ddThh:mm:ss+hh:mm AM format',
    'should render correct date if UTC date in yyyy-mm-ddThh:mm:ss+hh:mm PM format',
    'should render correct date if UTC date in yyyy-mm-ddThh:mm:ssZ AM format',
    'should render correct date if UTC date in yyyy-mm-ddThh:mm:ssZ format',
    'should render correct date if short format specified for UTC date with time',
    'should render correct date for local zone with time',
    'should render correct date if short format specified for UTC date without time',
    'should format dates according to format',
    'should format times according to format 12h',
    'should format times according to format 24h',
    'should format date times according to format',
    'should handle null dates',
    'should handle non-ISO BST dates',
    'should handle non-ISO GMT dates',
    'should handle already formatted BST date',
    'should handle already formatted GMT date',
    'should handle invalid dates'
  ];
  const contractIds = scenarios.map(scenario => `DateFormatter Toolkit parity ${scenario}`);
  const partialScenarios = new Set([
    'should render correct date if UTC date in yyyy-mm-ddThh:mm:ss AM format',
    'should render correct date if UTC date in yyyy-mm-ddThh:mm:ss noon format',
    'should render correct date if UTC date in yyyy-mm-ddThh:mm:ss PM format',
    'should render correct date if UTC date in yyyy-mm-ddThh:mm:ss midnight format',
    'should render correct date if UTC date in yyyy-mm-ddThh:mm:ss+hh:mm AM format',
    'should render correct date if UTC date in yyyy-mm-ddThh:mm:ss+hh:mm PM format',
    'should render correct date if UTC date in yyyy-mm-ddThh:mm:ssZ AM format',
    'should render correct date if UTC date in yyyy-mm-ddThh:mm:ssZ format',
    'should render correct date for local zone with time'
  ]);

  assert.equal(source?.disposition, 'partial');
  assert.equal(source?.sourceSpecSha256, sourceHash);
  assert.deepEqual(source?.caseInventory, { active: 26, skipped: 0 });
  assert.deepEqual(source?.scenarios, scenarios);
  assert.deepEqual(legacy?.caseInventory, { active: 26, skipped: 0 });
  assert.equal(legacy?.sourceSpecSha256, sourceHash);
  assert.match(legacy?.runner ?? '', new RegExp(revision));
  assert.deepEqual(legacy?.scenarios, scenarios);
  assert.deepEqual(legacy?.caseMappings.map(item => item.sourceScenario), scenarios);
  assert.ok(legacy?.caseMappings.every((item, index) => item.status === (partialScenarios.has(item.sourceScenario) ? 'partial' : 'mapped') && item.coreIds.length === 1 && item.coreIds[0] === contractIds[index]));
  assert.deepEqual(group?.core.map(item => item.id), [...contractIds,
    'DateFormatter Toolkit timezone portability renders local timestamps using the active timezone and its seasonal offset']);
  assert.ok(contractIds.every(id => inventory.editorUnit.required.includes(id)));
  const timezoneId = 'DateFormatter Toolkit timezone portability renders local timestamps using the active timezone and its seasonal offset';
  assert.ok(inventory.editorUnit.required.includes(timezoneId));
  assert.deepEqual(featureMap.features.find(item => item.feature === 'Toolkit DatePipe timezone portability')?.contracts.editorUnit, [timezoneId]);
  assert.ok(group?.entryPoints.includes('@hmcts/rpx-xui-core-lib/case/notifier'));
  assert.ok(group?.gaps.some(gap => /host timezone/i.test(gap)));
  assert.ok(group?.gaps.some(gap => /Date\.parse.*toLocaleDateString/i.test(gap)));
});

test('Toolkit case flag read inventory records per-case mappings and the disabled source case', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const sources = ledger.sources.toolkit.testFiles;
  const group = ledger.groups.find(item => item.id === 'toolkit-case-flags-read-workflow');
  /** @type {[string, string, number, number][]} */
  const sourceSpecs = [
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/case-flag/read-case-flag-field.component.spec.ts', '5d22c46f724b957564eb7100f8a951ea10184891dc63a64ca62839e145e86685', 17, 1],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/case-flag/components/case-flag-table/case-flag-table.component.spec.ts', '241c72645ca2a50d9d0f97bafdd2dfd736235ef0ac411dd9e5cf2f1cf6180ee7', 12, 0]
  ];
  const disabled = 'should map a Flags case field to a Flags object even if it has no flag details';
  const expectedMappings = [
    [sourceSpecs[0][0], 'should order parties by active PVP first, and not prioritise inactive PVP-only parties', 'Case flag summary migration contract prioritises an active PVP party over an inactive PVP-only party'],
    [sourceSpecs[0][0], 'should extract all flags-related data from the CaseView object in the snapshot data, not grouping flags by groupId', 'Case flag summary migration contract keeps external party groups separate and marks the external read context'],
    [sourceSpecs[0][0], 'should extract all flags-related data from the CaseView object, grouping flags by groupId, where flags.details is null', 'Case flag summary migration contract merges grouped flags when one member has null details'],
    [sourceSpecs[0][0], 'should not map a Flags case field to a Flags object when the case field value is falsy', 'Case flag summary migration contract omits Flags fields with null or undefined values'],
    [sourceSpecs[0][0], 'should select the correct (i.e. new) flag to display on the summary page, as part of the Request Support journey for legal reps', 'Case flag summary migration contract displays the selected new flag in legal-representative Request Support context'],
    [sourceSpecs[0][0], "should show nothing on the summary page if the flag's CaseField object has no value", 'Case flag summary migration contract leaves a null selected CaseField blank in create context'],
    [sourceSpecs[1][0], 'should not display case flag table if there is no case flag data', 'Case flag table rendered contracts does not render a table when flag data is absent'],
    [sourceSpecs[1][0], 'should display the sub-type value (i.e. language name) when displaying a "language interpreter" case flag type', 'Case flag table rendered contracts renders the language interpreter subtype in the second flag row'],
    [sourceSpecs[1][0], 'should not display the blank column when displaying case flags', 'Case flag table rendered contracts renders the supplied caption and column heading with all four translated status tags and formatted dates'],
    [sourceSpecs[1][0], 'should not display "Update Reason: " for internal users if no flag update comment for "Not approved" or "Inactive" flag', 'Case flag table rendered contracts omits empty update reasons for Inactive and Not approved flags'],
    [sourceSpecs[1][0], 'should display English values for flag name, "Other" description, sub-type value, and comments if in default language', 'Case flag table rendered contracts renders the complete English flag name, Other description, subtype, and comment'],
    [sourceSpecs[1][0], 'should display Welsh values for flag name, "Other" description, sub-type value, and comments if in Welsh language mode', 'Case flag table rendered contracts renders Welsh flag values and falls back to supplied English fields when Welsh text is absent'],
    [sourceSpecs[1][0], 'should render active PF0021 with icon and uppercase & bold PVP prefix label', 'Case flag table rendered contracts uses the PVP override only for active PF0021 and retains its ordinary name when inactive'],
    [sourceSpecs[1][0], 'should not render PF0021 override label/icon when the PVP flag is inactive', 'Case flag table rendered contracts uses the PVP override only for active PF0021 and retains its ordinary name when inactive']
  ];

  assert.equal(ledger.sources.toolkit.revision, '64356ad3baa57f6dbb5b40bd946eda80317e2f8a');
  for (const [path, hash, active, skipped] of sourceSpecs) {
    const source = sources.find(item => item.path === path);
    const legacy = group?.legacy.find(item => item.path === path);
    assert.equal(source?.disposition, 'mapped', path);
    assert.equal(source?.sourceSpecSha256, hash, path);
    assert.deepEqual(source?.caseInventory, { active, skipped }, path);
    assert.ok(group?.evidence.includes(path), `${path}: read-workflow crosswalk evidence`);
    assert.deepEqual(legacy?.caseInventory, { active, skipped }, `${path}: crosswalk case count`);
    assert.equal(legacy?.sourceSpecSha256, hash, `${path}: crosswalk source identity`);
    assert.equal(legacy?.scenarios.length, active, `${path}: active scenario inventory`);
    assert.deepEqual(legacy?.caseMappings.map(item => item.sourceScenario), legacy?.scenarios, `${path}: scenario mapping order`);
    assert.equal(legacy?.caseMappings.length, active, `${path}: every active case mapped`);
    assert.ok(legacy?.caseMappings.every(item => ['mapped', 'partial'].includes(item.status) &&
      Array.isArray(item.coreIds) && Array.isArray(item.coreDrivers)), `${path}: each mapping has a disposition and explicit references`);
    for (const item of legacy?.caseMappings ?? []) {
      for (const id of item.coreIds) {
        assert.ok(inventory.editorUnit.required.includes(id), `${path}: unknown required Core ID ${id}`);
        assert.ok(group?.core.some(core => core.lane === 'editorUnit' && core.id === id), `${path}: mapping ID absent from crosswalk core inventory`);
      }
      for (const title of item.coreDrivers) {
        assert.ok(inventory.editorDrivers.required.some(required => required.title === title), `${path}: unknown required Core driver ${title}`);
        assert.ok(group?.core.some(core => core.lane === 'editorDrivers' && core.id.title === title), `${path}: driver absent from crosswalk core inventory`);
      }
      assert.ok(item.status !== 'mapped' || item.coreIds.length + item.coreDrivers.length > 0,
        `${path}: mapped cases must cite a required Core assertion`);
    }
  }
  for (const [path, scenario, id] of expectedMappings) {
    const legacy = group?.legacy.find(item => item.path === path);
    const item = legacy?.caseMappings.find(candidate => candidate.sourceScenario === scenario);
    assert.equal(item?.status, 'mapped', scenario);
    assert.deepEqual(item?.coreIds, [id], scenario);
    assert.ok(inventory.editorUnit.required.includes(id), `${scenario}: required Core contract`);
    assert.ok(group?.core.some(core => core.lane === 'editorUnit' && core.id === id), `${scenario}: crosswalk Core contract`);
  }
  const readPath = sourceSpecs[0][0];
  const source = sources.find(item => item.path === readPath);
  const legacy = group?.legacy.find(item => item.path === readPath);
  assert.deepEqual(source?.skippedScenarios, [disabled]);
  assert.deepEqual(legacy?.skippedScenarios, [disabled]);
  const launcher = legacy?.caseMappings.find(item => item.sourceScenario === 'should extract the correct flags-related data for a given FlagLauncher field instance');
  const launcherId = 'Toolkit case flag read workflow isolates flags for each launcher on distinct case tabs';
  const launcherContractId = 'Case flag summary migration contract selects the exact Flags fields for the active launcher on one shared CaseView';
  assert.deepEqual([launcher?.sourceLine, launcher?.status, launcher?.coreDrivers], [909, 'mapped', [launcherId]]);
  assert.deepEqual(launcher?.coreIds, [
    'Case flag summary migration contract groups internal flags by party and separates case-level flags from matching tab fields',
    launcherContractId
  ]);
  assert.match(launcher?.note ?? '', /keeps one CaseView unchanged while switching the selected launcher.*first tab yields nine flags and the second yields only CaseFlag3/);
  assert.ok(inventory.editorUnit.required.includes(launcherContractId));
  assert.ok(group?.core.some(core => core.lane === 'editorUnit' && core.id === launcherContractId));
  const grouped = legacy?.caseMappings.find(item => item.sourceScenario ===
    'should extract all flags-related data from the CaseView object in the snapshot data, grouping flags by groupId');
  assert.equal(grouped?.status, 'mapped');
  assert.deepEqual(grouped?.coreIds, [
    'Case flag summary migration contract groups internal flags by party and separates case-level flags from matching tab fields',
    'Case flag summary migration contract maps the full Toolkit grouped CaseView matrix across nine flag fields and five party groups',
    launcherContractId
  ]);
  const selected = legacy?.caseMappings.find(item => item.sourceScenario ===
    'should select the correct (i.e. selected) flag to display on the summary page, as part of the Manage Case Flags journey v2.1');
  assert.equal(selected?.status, 'mapped');
  assert.deepEqual(selected?.coreIds, [
    'Case flag summary migration contract uses the selected update flag and overlays the current status and form values'
  ]);
  assert.ok(group?.gaps.some(gap => /all 17 active read-field source cases.*other grouped-party flag-date matrices.*Create Case Flag v1\/v2\.1.*Manage Support.*no-value CaseField.*Manage Case Flags v1\/v2\.1/i.test(gap)));
  assert.ok(group?.gaps.some(gap => /language-interpreter subtype row.*direct Core assertions/i.test(gap)));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('Toolkit CaseFlagRefdataService crosswalk records the exact service-ID-only request', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/services/case-flag/case-flag-refdata.service.spec.ts';
  const sourceHash = '2b68b01732b59ac2abd125e4ab54b5efa88811ca8533a2fbf80d12f84aa73b53';
  const scenario = 'should retrieve the Case Flags reference data for the given service ID';
  const contractId = 'Case flag reference data migration contract requests the service-ID-only URL and returns FlagDetails';
  const externalScenario = 'should retrieve the external Case Flags reference data for the given service ID if externalFlagsOnly is true';
  const externalContractId = 'Case flag reference data migration contract requests external flags when Welsh translations are explicitly disabled';
  const welshPartyScenario = 'should retrieve the Case Flags reference data for the given service ID, flag type, and Welsh language versions required';
  const welshPartyContractId = 'Case flag reference data migration contract requests Welsh party flags without external-only filtering and returns FlagDetails';
  const source = ledger.sources.toolkit.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'toolkit-case-flag-refdata-service-parity');
  const mapped = group?.legacy[0].caseMappings.find(item => item.sourceScenario === scenario);
  const external = group?.legacy[0].caseMappings.find(item => item.sourceScenario === externalScenario);
  const welshParty = group?.legacy[0].caseMappings.find(item => item.sourceScenario === welshPartyScenario);

  assert.equal(source?.sourceSpecSha256, sourceHash);
  assert.deepEqual(source?.caseInventory, { active: 12, skipped: 0 });
  assert.match(source?.rationale ?? '', /Eleven exact source cases map.*construction smoke case remains partial/);
  assert.equal(group?.legacy[0].sourceSpecSha256, sourceHash);
  assert.equal(group?.legacy[0].runner, 'Karma/Jasmine at current Toolkit master b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc');
  assert.ok(group?.evidence.includes('https://github.com/hmcts/ccd-case-ui-toolkit/blob/b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc/projects/ccd-case-ui-toolkit/src/lib/shared/services/case-flag/case-flag-refdata.service.spec.ts'));
  assert.deepEqual(group?.legacy[0].caseMappings.filter(item => item.status === 'mapped').length, 11);
  assert.deepEqual(group?.legacy[0].caseMappings.filter(item => item.status === 'partial').length, 1);
  assert.equal(welshParty?.sourceLine, 114);
  assert.equal(welshParty?.status, 'mapped');
  assert.deepEqual(welshParty?.coreIds, [welshPartyContractId]);
  assert.ok(group?.core.some(item => item.lane === 'editorUnit' && item.id === welshPartyContractId));
  assert.ok(inventory.editorUnit.required.includes(welshPartyContractId));
  assert.equal(mapped?.status, 'mapped');
  assert.deepEqual(mapped?.coreIds, [contractId]);
  assert.ok(group?.core.some(item => item.lane === 'editorUnit' && item.id === contractId));
  assert.ok(inventory.editorUnit.required.includes(contractId));
  assert.equal(external?.sourceLine, 135);
  assert.equal(external?.status, 'mapped');
  assert.deepEqual(external?.coreIds, [
    'Case flag reference data migration contract requests flags without Welsh translations when explicitly disabled',
    externalContractId
  ]);
  assert.ok(group?.core.some(item => item.lane === 'editorUnit' && item.id === externalContractId));
  assert.ok(inventory.editorUnit.required.includes(externalContractId));
});

test('Toolkit Query confirmation visible variants map to rendered Core contracts on the unchanged current source spec', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const features = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  const required = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const sourcePath = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/query-management/components/query-confirmation/query-confirmation.component.spec.ts';
  const sourceSha = 'cd156759aadb48cffd6184aff0ac29651d69b1ba8645661d1a259dd627d23d0e';
  const variants = [
    'new query', 'query response', 'follow-up query',
    'new query by HMCTS staff', 'query response by Professional user', 'follow-up query by HMCTS staff'
  ];
  const group = ledger.groups.find(item => item.id === 'toolkit-query-management-native-state-crosswalk');
  const source = ledger.sources.toolkit.testFiles.find(item => item.path === sourcePath);
  const legacy = group?.legacy.find(item => item.path === sourcePath);
  const feature = features.features.find(item => item.feature === 'Case editor: documents and queries');
  assert.equal(source?.sourceSpecSha256, sourceSha);
  assert.equal(legacy?.sourceSpecSha256, sourceSha);
  assert.deepEqual(source?.caseInventory, { active: 14, skipped: 0 });

  for (const variant of variants) {
    const sourceScenario = `should display correct details for ${variant}`;
    const coreId = `Query confirmation rendered source parity renders '${variant}' details and case navigation`;
    assert.deepEqual(group?.sourceCaseCrosswalk.filter(item => item.sourceSpec === sourcePath && item.sourceScenario === sourceScenario), [
      { sourceSpec: sourcePath, sourceScenario, coreId, status: 'mapped' }
    ]);
    assert.ok(group?.core.some(item => item.lane === 'editorUnit' && item.id === coreId));
    assert.ok(inventory.editorUnit.required.includes(coreId));
    assert.ok(required.includes(coreId));
    assert.ok(feature?.contracts.editorUnit.includes(coreId));
  }
});

test('Toolkit QueryListItem closure and mixed-child date cases map to required public Core contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const sourcePath = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/query-management/models/query-list/query-list-item/query-list-item.model.spec.ts';
  const sourceSha = '77dc81493ceb3695d012a1105381302491c64f14527f225f8dbfa29f03c0ce28';
  const source = ledger.sources.toolkit.testFiles.find(item => item.path === sourcePath);
  const group = ledger.groups.find(item => item.id === 'toolkit-query-management-native-state-crosswalk');
  const legacy = group?.legacy.find(item => item.path === sourcePath);
  const required = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const features = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  const feature = features.features.find(item => item.feature === 'Case editor: documents and queries');
  const cases = [
    ['should return CLOSED if deeply nested child is closed', 'propagates a deeply nested closed child and clears that state when reopened'],
    ['should return lastChild.createdOn when last is FOLLOWUP and a RESPOND exists', 'uses the final follow-up date when an earlier child is a response'],
    ['should return last FOLLOWUP when types are mixed but no RESPOND', 'uses the follow-up date among other typed children without a response'],
    ['should return the last FOLLOWUP when RESPOND and FOLLOWUP are mixed and last is FOLLOWUP', 'uses the latest follow-up date and ignores a later response when a follow-up exists'],
    ['should fallback to lastSubmittedMessage when RESPOND exists but no FOLLOWUP', 'falls back to the latest submission date in a response-only thread'],
  ];

  assert.equal(source?.sourceSpecSha256, sourceSha);
  assert.deepEqual(source?.caseInventory, { active: 32, skipped: 0 });
  assert.equal(legacy?.sourceSpecSha256, sourceSha);
  for (const [sourceScenario, title] of cases) {
    const coreId = `Query list item migration contract ${title}`;
    const matches = group?.sourceCaseCrosswalk.filter(item => item.sourceSpec === sourcePath && item.sourceScenario === sourceScenario);
    assert.deepEqual(matches, [{ sourceSpec: sourcePath, sourceScenario, coreId, status: 'mapped' }]);
    assert.ok(group?.core.some(item => item.lane === 'editorUnit' && item.id === coreId));
    assert.ok(inventory.editorUnit.required.includes(coreId));
    assert.ok(required.includes(coreId));
    assert.ok(feature?.contracts.editorUnit.includes(coreId));
  }
});

test('Toolkit QueryManagementUtils source cases map to required Core contracts with the disabled case retained', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const sourcePath = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/query-management/utils/query-management.utils.spec.ts';
  const source = ledger.sources.toolkit.testFiles.find(item => item.path === sourcePath);
  const group = ledger.groups.find(item => item.id === 'toolkit-query-management-native-state-crosswalk');
  const legacy = group?.legacy.find(item => item.path === sourcePath);
  const scenarios = [
    'should return a FormDocument',
    'should return case message data for new query',
    'should return case message data for respond or followup query',
    'should return "Yes" for isClosed when closeQuery is true',
    'should fallback to "id" if uid is not present',
    'should fallback to forename + surname if name is not provided',
    'should return value for Complex type field when id matches caseLevelCaseFieldId',
    'should return value for Complex type field when value is a non-empty object',
    'should return null for Collection type field',
    'should return true for non-empty object',
    'should return false for empty object',
    'should return false for non-object types',
    'should use uid and name if available',
    'should fallback to id and forename + surname',
    'should set isClosed to Yes when closeQuery is true',
    'should set isClosed to No when closeQuery is false',
    'should fallback to forename + surname when name is missing',
    'should set messageType as RESPOND if passed as RESPOND',
    'should set messageType as FOLLOWUP if passed as FOLLOWUP',
    'should set messageType as undefined if invalid type is passed'
  ];
  const disabled = ['should return case message data for new query for HMCTS staff'];

  assert.equal(ledger.sources.toolkit.revision, '64356ad3baa57f6dbb5b40bd946eda80317e2f8a');
  assert.equal(source?.disposition, 'partial');
  assert.equal(source?.sourceSpecSha256, '7ef0f3e08dd5636ef51bb2470a5e7c923b455bc5d258a9e62bbd0c79e2db024a');
  assert.deepEqual(source?.caseInventory, { active: 20, skipped: 1 });
  assert.deepEqual(source?.skippedScenarios, disabled);
  assert.equal(legacy?.sourceSpecSha256, source.sourceSpecSha256);
  assert.match(legacy?.runner ?? '', /02e995e6f665fa61382b5eaf634972888a396561/);
  assert.deepEqual(legacy?.caseInventory, { active: 20, skipped: 1 });
  assert.deepEqual(legacy?.scenarios, scenarios);
  assert.deepEqual(legacy?.skippedScenarios, disabled);
  assert.deepEqual(legacy?.caseMappings.map(item => item.sourceScenario), scenarios);
  assert.equal(legacy?.caseMappings.length, 20);
  const utilityMappings = [
    [scenarios[8], 'mapped', 'Query management utility migration contract extracts only a populated editable case-level Complex query collection'],
    [scenarios[9], 'mapped', 'Query management utility migration contract rejects empty objects and non-object values as non-empty query collections'],
    [scenarios[10], 'mapped', 'Query management utility migration contract rejects empty objects and non-object values as non-empty query collections'],
    [scenarios[11], 'mapped', 'Query management utility migration contract rejects empty objects and non-object values as non-empty query collections'],
    [scenarios[12], 'mapped', 'Query management utility migration contract prefers uid over id when both user identifiers are present'],
    [scenarios[13], 'mapped', 'Query management utility migration contract falls back to id when uid is missing and display name is unavailable'],
    [scenarios[5], 'mapped', 'Query management utility migration contract uses the forename and surname when display name is missing'],
    [scenarios[16], 'mapped', "Query list migration contract writes the supported collection payload for 'a response' and retains the historical staff marker"],
    [scenarios[18], 'mapped', 'Query management utility migration contract preserves the author fallback in a FOLLOWUP payload'],
    [scenarios[4], 'mapped', 'Query management utility migration contract falls back to id when uid is missing and display name is unavailable'],
    [scenarios[19], 'mapped', 'Query management utility migration contract leaves messageType undefined when an unknown response type is supplied'],
  ];
  for (const [scenario, status, coreId] of utilityMappings) {
    const mapping = legacy?.caseMappings.find(item => item.sourceScenario === scenario);
    assert.equal(mapping?.status, status, scenario);
    assert.ok(mapping?.coreIds.includes(coreId), `${scenario}: direct utility contract`);
    assert.ok(group?.core.some(core => core.lane === 'editorUnit' && core.id === coreId), `${scenario}: registered Core evidence`);
  }
  assert.ok(legacy?.caseMappings.find(item => item.sourceScenario === scenarios[7])?.status === 'partial',
    'mislabeled non-empty extraction fixture remains partial');
  for (const item of legacy?.caseMappings ?? []) {
    assert.ok(['mapped', 'partial', 'gap'].includes(item.status), item.sourceScenario);
    assert.ok(Array.isArray(item.coreIds) && Array.isArray(item.coreDrivers), item.sourceScenario);
    for (const id of item.coreIds) {
      assert.ok(inventory.editorUnit.required.includes(id), `${item.sourceScenario}: required Core ID`);
      assert.ok(group?.core.some(core => core.lane === 'editorUnit' && core.id === id), `${item.sourceScenario}: crosswalk Core ID`);
    }
    assert.ok(item.status !== 'mapped' || item.coreIds.length + item.coreDrivers.length > 0,
      `${item.sourceScenario}: mapped case has direct Core evidence`);
    if (item.status === 'gap') assert.deepEqual([item.coreIds, item.coreDrivers], [[], []], item.sourceScenario);
  }
  assert.ok(legacy?.caseMappings.find(item => item.sourceScenario === scenarios[16])?.status === 'mapped',
    'response author fallback is covered by the focused required Core payload assertion');
  assert.deepEqual(
    legacy?.caseMappings.find(item => item.sourceScenario === scenarios[16])?.coreIds,
    ["Query list migration contract writes the supported collection payload for 'a response' and retains the historical staff marker"],
    'RESPOND source fallback maps to the RESPOND payload contract'
  );
  assert.deepEqual(
    legacy?.caseMappings.find(item => item.sourceScenario === scenarios[18])?.coreIds,
    ["Query list migration contract writes the supported collection payload for 'a followup' and retains the historical staff marker", 'Query management utility migration contract preserves the author fallback in a FOLLOWUP payload'],
    'FOLLOWUP source type maps to the existing payload and the new utility assertion'
  );
  const respondCloseFalseId = "Query list migration contract writes the supported collection payload for 'a response with closeQuery false' and retains the historical staff marker";
  assert.deepEqual(
    legacy?.caseMappings.find(item => item.sourceScenario === scenarios[15]),
    { sourceScenario: scenarios[15], coreIds: [respondCloseFalseId], coreDrivers: [], status: 'mapped', note: 'The Core response payload contract asserts closeQuery false produces isClosed No while retaining RESPOND messageType.' },
    'RESPOND with closeQuery false has its own required Core assertion'
  );
  assert.ok(inventory.editorUnit.required.includes(respondCloseFalseId), 'RESPOND close-false assertion is required');
  assert.ok(group?.core.some(core => core.lane === 'editorUnit' && core.id === respondCloseFalseId), 'RESPOND close-false assertion is in the crosswalk');
  const invalidMessageTypeId = 'Query management utility migration contract leaves messageType undefined when an unknown response type is supplied';
  const invalidMessageType = legacy?.caseMappings.find(item => item.sourceScenario === scenarios[19]);
  assert.equal(invalidMessageType?.status, 'mapped', 'invalid messageType has a direct required Core assertion');
  assert.ok(invalidMessageType?.coreIds.includes(invalidMessageTypeId));
  assert.ok(inventory.editorUnit.required.includes(invalidMessageTypeId));
  assert.ok(group?.core.some(core => core.lane === 'editorUnit' && core.id === invalidMessageTypeId));
  assert.ok(group?.gaps.some(gap => /fallback when both uid and id are absent/i.test(gap)));
  assert.ok(group?.gaps.some(gap => /source Complex\/non-empty-object and Collection-type fixture mismatches/i.test(gap)));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('Toolkit QueryCheckYourAnswers rendered and form cases map to required Core contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const sourcePath = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/query-management/components/query-check-your-answers/query-check-your-answers.component.spec.ts';
  const source = ledger.sources.toolkit.testFiles.find(item => item.path === sourcePath);
  const group = ledger.groups.find(item => item.id === 'toolkit-query-check-your-answers-parity');
  const legacy = group?.legacy.find(item => item.path === sourcePath);
  const inventory = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const feature = mapping.features.find(item => item.feature === 'Query qualification');
  const serviceFeature = mapping.features.find(item => item.feature === 'Case query write journeys');
  const renderedSpec = readFileSync(new URL('./editor/query-check-your-answers-rendered.spec.ts', import.meta.url), 'utf8');
  const respondId = 'QueryCheckYourAnswers rendered migration contracts renders the RESPOND heading and submitted-query, response, attachment and close rows';
  const followupId = 'QueryCheckYourAnswers rendered migration contracts renders the FOLLOWUP heading and query-detail and attachment rows';
  const validityId = 'QueryCheckYourAnswers rendered migration contracts keeps an empty query form invalid and accepts the required name and body when filled';
  const newQueryId = 'QueryCheckYourAnswers rendered migration contracts renders the NEW_QUERY caption, heading and five summary columns';
  const submitId = 'Query check-your-answers contracts submits a new query under the resolved field with or without existing messages';
  const expected = [
    ['should display correct columns for raise a query', newQueryId],
    ['should display correct columns for respond to a query', respondId],
    ['should display correct columns for following up a query', followupId],
    ['should be invalid when form controls are empty', validityId],
    ['should be valid when form controls are filled', validityId],
    ['should initialize newQueryData correctly when fieldId is set', submitId],
    ['should create a new query data structure when no existing collection matches', submitId]
  ];

  assert.equal(ledger.sources.toolkit.revision, '64356ad3baa57f6dbb5b40bd946eda80317e2f8a');
  assert.equal(ledger.sources.toolkit.upstreamSnapshot.currentMaster, 'befe384f55ac08123c3f81fe30cbdabc784fe0f0');
  assert.equal(source?.disposition, 'partial');
  assert.equal(source?.sourceSpecSha256, '0037d42b7d106915c2ad6b6a0a294773846128fd771e69b265a1285580e4b621');
  assert.deepEqual(source?.caseInventory, { active: 31, skipped: 0 });
  assert.equal(legacy?.sourceSpecSha256, source?.sourceSpecSha256);
  assert.deepEqual(legacy?.caseInventory, { active: 31, skipped: 0 });
  for (const [scenario, id] of expected) {
    const item = legacy?.caseMappings.find(candidate => candidate.sourceScenario === scenario);
    assert.equal(item?.status, 'mapped', scenario);
    assert.deepEqual(item?.coreIds, [id], scenario);
    assert.ok(inventory.editorUnit.required.includes(id), `${scenario}: required Core contract`);
    assert.ok(group?.core.some(core => core.lane === 'editorUnit' && core.id === id), `${scenario}: crosswalk Core contract`);
    assert.ok(feature?.contracts.editorUnit.includes(id), `${scenario}: feature attribution`);
  }
  const messageResolution = legacy?.caseMappings.find(item => item.sourceScenario === 'should set fieldId based on messageId when found');
  assert.equal(messageResolution?.status, 'mapped');
  assert.ok(messageResolution?.coreIds.includes('Query check-your-answers contracts resolves the route message to its collection through the Query Check Your Answers service boundary'));
  const absentEvent = legacy?.caseMappings.find(item => item.sourceScenario === 'should set fieldId to undefined when eventData is unavailable');
  assert.equal(absentEvent?.status, 'partial', 'Core empty-string field ID remains a documented redesign divergence from source undefined');
  assert.ok(absentEvent?.coreIds.includes('Query check-your-answers contracts clears stale query collection state when Check Your Answers initializes without event data'));
  const missingFirstPageFields = legacy?.caseMappings.find(item => item.sourceScenario === 'should return undefined when wizard_page_fields is missing in wizard_pages');
  const missingFirstPageFieldsId = 'Query-management service boundary coverage returns undefined when the first wizard page omits its field list';
  assert.deepEqual(missingFirstPageFields, {
    sourceScenario: 'should return undefined when wizard_page_fields is missing in wizard_pages',
    sourcePath,
    sourceCommit: 'b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc',
    sourceSpecSha256: 'a6242ac3466d32117df0eb5292e941a67afeed8435e1f19f531f426c404fdf97',
    sourceLine: 740,
    status: 'mapped',
    coreIds: [missingFirstPageFieldsId],
    note: 'The Core test supplies one eligible query collection and wizard_pages containing a first page with no wizard_page_fields, then asserts the source-equivalent field-order helper returns undefined.'
  });
  assert.ok(inventory.editorUnit.required.includes(missingFirstPageFieldsId));
  assert.ok(group?.core.some(core => core.lane === 'editorUnit' && core.id === missingFirstPageFieldsId));
  assert.ok(serviceFeature?.contracts.editorUnit.includes(missingFirstPageFieldsId));
  for (const id of [
    'Query check-your-answers contracts resolves the route message to its collection through the Query Check Your Answers service boundary',
    'Query check-your-answers contracts clears stale query collection state when Check Your Answers initializes without event data'
  ]) {
    assert.ok(inventory.editorUnit.required.includes(id), `${id}: required Core contract`);
    assert.ok(feature?.contracts.editorUnit.includes(id), `${id}: feature attribution`);
    assert.ok(group?.core.some(core => core.lane === 'editorUnit' && core.id === id), `${id}: crosswalk Core contract`);
  }
  assert.deepEqual(legacy?.caseMappings.filter(item => item.coreIds.includes(submitId))
    .map(item => [item.sourceLine, item.sourceCommit, item.sourceSpecSha256]), [
    [756, 'b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc', 'a6242ac3466d32117df0eb5292e941a67afeed8435e1f19f531f426c404fdf97'],
    [769, 'b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc', 'a6242ac3466d32117df0eb5292e941a67afeed8435e1f19f531f426c404fdf97']
  ]);
  assert.equal(legacy?.caseMappings.filter(item => item.status === 'mapped').length, 30);
  assert.equal(legacy?.caseMappings.filter(item => item.status === 'partial').length, 1);
  assert.equal((renderedSpec.match(/root\.querySelector\('\.govuk-caption-l'\)\)\.toBeNull\(\)/g) ?? []).length, 2,
    'RESPOND and FOLLOWUP contracts both assert the source caption absence');
  assert.ok(group?.gaps.some(gap => /Some field-resolution cases map through/.test(gap)));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('Toolkit palette maps the pinned unsupported fallback through both public wrappers', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const toolkit = ledger.sources.toolkit;
  const revision = '1323f52f622aa8ca2f3af9adef120edf8124d089';
  const path = 'playwright_tests/tests/palette-dispatch.negative.spec.ts';
  const hash = '304c3169b5f8864b6d94d54cd33424388c84b6f8928725fd3805537ace81dc7a';
  const counts = { active: 1, skipped: 0 };
  const scenario = 'shows the unsupported fallback for unknown field types and launcher arguments in both modes';
  const group = ledger.groups.find(item => item.id === 'toolkit-palette-unsupported-dispatch');
  const core = {
    projectName: 'chromium',
    title: 'Core renders the palette fallback for unsupported types and unknown launchers in both modes',
    feature: 'toolkit-field-controls',
    file: 'tests/browser/toolkit-field-controls/toolkit-field-controls.spec.mjs'
  };

  assert.equal(toolkit.revision, '64356ad3baa57f6dbb5b40bd946eda80317e2f8a');
  const current = toolkit.sourceOverlays.find(item => item.revision === revision);
  for (const records of [toolkit.testFiles, current?.testFiles]) {
    assert.deepEqual(records?.filter(item => item.path === path)
      .map(item => [item.disposition, item.sourceSpecSha256, item.caseInventory]), [['mapped', hash, counts]]);
  }
  assert.equal(group?.legacy.length, 1);
  const [source] = group.legacy;
  assert.match(source.runner, new RegExp(revision));
  assert.deepEqual([source.path, source.sourceSpecSha256, source.caseInventory, source.scenarios], [path, hash, counts, [scenario]]);
  assert.deepEqual(source.caseMappings.map(item => [item.sourceScenario, item.sourceLine, item.status, item.coreIds]),
    [[scenario, 5, 'mapped', [core.title]]]);
  assert.deepEqual(group.core, [{ lane: 'browser', id: core }]);
  assert.deepEqual(inventory.browser.required.filter(item => item.title === core.title), [core]);
  const feature = mapping.features.find(item => item.feature === 'Toolkit field controls');
  assert.deepEqual(feature?.contracts.browser.filter(item => item.title === core.title), [core]);
  assert.equal(group.owner.acceptance, 'pending');
  assert.equal(group.consumerAcceptance, 'pending');
});

test('Toolkit Case file maps pinned dispatch, folder expansion, HTML handoff and scoped move failure', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const toolkit = ledger.sources.toolkit;
  const revision = '1323f52f622aa8ca2f3af9adef120edf8124d089';
  const path = 'playwright_tests/tests/palette-dispatch.positive.spec.ts';
  const hash = '84319f50092c05fbf61994b8a43aa759d5629219661fcde7b4caa10b7dfc5d43';
  const counts = { active: 1, skipped: 0 };
  const scenario = 'uses ComponentLauncher arguments for read and write dispatch';
  const folderPath = 'playwright_tests/tests/launcher-mini-apps.spec.ts';
  const folderRevision = 'b9ef152b2ea618b1ece97030fb6a00793c3bb931';
  const folderHash = '4b9608766657a23fd28c4f689881f5e3f0a8f98948077d904b59f7c11e4fc27e';
  const folderInventory = { active: 6, skipped: 0 };
  const folderScenario = 'loads a service-faked case file for the routed case and expands its document tree';
  const htmlScenario = 'opens HTML documents directly instead of mounting the media viewer';
  const moveScenario = 'shows a category update failure and withholds move permission without update ACL';
  const group = ledger.groups.find(item => item.id === 'toolkit-palette-case-file-dispatch');
  const core = {
    projectName: 'chromium',
    title: 'renders the READONLY Case file launcher through both public field wrappers',
    file: 'tests/editor/file-view-read.spec.mjs'
  };
  const html = { ...core, title: 'opens an HTML case-file document directly without mounting Media Viewer' };
  const move = 'Advanced search readers shows the generic case-file error when an authorized folder move returns an untyped failure';
  const readOnly = { ...core, title: 'hides Change folder for a read-only document' };
  const combined = { ...core, title: 'shows an untyped move failure then withholds Change folder on the read-only route' };
  const requiredSpecs = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const current = toolkit.sourceOverlays.find(item => item.revision === revision);

  for (const records of [toolkit.testFiles, current?.testFiles]) {
    assert.deepEqual(records?.filter(item => item.path === path)
      .map(item => [item.disposition, item.sourceSpecSha256, item.caseInventory]), [['mapped', hash, counts]]);
  }
  assert.equal(group?.legacy.length, 2);
  const source = group.legacy.find(item => item.path === path);
  const folder = group.legacy.find(item => item.path === folderPath);
  assert.deepEqual([source.path, source.sourceSpecSha256, source.caseInventory, source.scenarios], [path, hash, counts, [scenario]]);
  assert.deepEqual(source.caseMappings.map(item => [item.sourceScenario, item.sourceLine, item.status, item.coreIds]),
    [[scenario, 5, 'mapped', [core.title]]]);
  assert.deepEqual([folder.runner, folder.sourceSpecSha256, folder.caseInventory, folder.scenarios],
    [`Pinned Toolkit Playwright source at ${folderRevision}`, folderHash, folderInventory, [folderScenario, htmlScenario, moveScenario]]);
  assert.deepEqual(folder.caseMappings.map(item => [item.sourceScenario, item.sourceLine, item.status, item.coreIds]),
    [[folderScenario, 28, 'mapped', [core.title]], [htmlScenario, 38, 'mapped', [html.title]],
      [moveScenario, 49, 'partial', [move, readOnly.title, combined.title]]]);
  assert.match(folder.caseMappings[0].note, /collapsed.*expands.*reveals the document through both public wrappers/);
  assert.match(folder.caseMappings[0].note, /route-ID forwarding and live HTTP remain unproven/);
  assert.match(folder.caseMappings[1].note, /exact same-origin fixture URL.*zero rendered Media Viewer hosts/);
  assert.match(folder.caseMappings[1].note, /leaving the correct URL handoff in place fails the no-viewer assertion/);
  assert.match(folder.caseMappings[1].note, /popup navigation, external document URLs and live HTTP remain unverified/);
  assert.ok(group.evidence.includes('https://github.com/hmcts/ccd-case-ui-toolkit/blob/b9ef152b2ea618b1ece97030fb6a00793c3bb931/playwright_tests/tests/launcher-mini-apps.spec.ts#L38-L46'));
  assert.match(folder.caseMappings[2].note, /untyped \{status: 503\}/);
  assert.match(folder.caseMappings[2].note, /combined Core browser fixture.*read-only route.*Change folder is absent/);
  assert.match(folder.caseMappings[2].note, /typed Core HttpErrorResponse with status 503 has a distinct message/);
  assert.ok(group.evidence.includes('https://github.com/hmcts/ccd-case-ui-toolkit/blob/b9ef152b2ea618b1ece97030fb6a00793c3bb931/playwright_tests/tests/launcher-mini-apps.spec.ts#L49-L67'));
  assert.ok(group.evidence.includes('https://github.com/hmcts/ccd-case-ui-toolkit/blob/b9ef152b2ea618b1ece97030fb6a00793c3bb931/playwright_tests/mocks/case-file-service.mock.ts#L46-L48'));
  assert.deepEqual(group.core, [
    { lane: 'editorDrivers', id: core },
    { lane: 'editorDrivers', id: html },
    { lane: 'editorUnit', id: move },
    { lane: 'editorDrivers', id: readOnly },
    { lane: 'editorDrivers', id: combined }
  ]);
  const feature = mapping.features.find(item => item.feature === 'Case editor: migrated case-file folders');
  for (const ids of [inventory.editorUnit.required, requiredSpecs, feature?.contracts.editorUnit]) {
    assert.equal(ids?.filter(item => item === move).length, 1);
  }
  for (const contract of [core, html, readOnly, combined]) {
    assert.deepEqual(inventory.editorDrivers.required.filter(item => item.title === contract.title), [contract]);
    assert.deepEqual(feature?.contracts.editorDrivers.filter(item => item.title === contract.title),
      [{ projectName: contract.projectName, title: contract.title }]);
  }
  assert.ok(group.gaps.some(gap => /synthetic categories/i.test(gap) && /HTTP-backed rendering/i.test(gap)));
  assert.equal(group.owner.acceptance, 'pending');
  assert.equal(group.consumerAcceptance, 'pending');
});

test('Toolkit Complex writer links binding, nested clearing and mandatory validation to two browser contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const toolkit = ledger.sources.toolkit;
  const revision = '1323f52f622aa8ca2f3af9adef120edf8124d089';
  const current = toolkit.sourceOverlays.find(item => item.revision === revision);
  const group = ledger.groups.find(item => item.id === 'toolkit-complex-writer-nested-clearing');
  const core = {
    projectName: 'chromium',
    title: 'Core complex writer clears a nested value while retaining its sibling and parent values',
    feature: 'toolkit-field-controls',
    file: 'tests/browser/toolkit-field-controls/toolkit-field-controls.spec.mjs'
  };
  const mandatory = { ...core, title: 'Core complex writer propagates a nested required field’s validity to its parent form' };
  const sources = [
    ['positive', '84b9c4ae21c35385ec0101c5a6f83d26e1b76910619706eff5bac730be5464ee', 'mapped', [
      [5, 'renders and binds a complex field control', 'mapped', [core]]
    ]],
    ['negative', 'dce7b35f77bbdf8b753d29e65be04185c2d803c2353a68624272038a36d9f874', 'mapped', [
      [5, 'validates a mandatory nested complex field', 'mapped', [mandatory]],
      [19, 'clears a nested value without losing its sibling or parent values', 'mapped', [core]]
    ]]
  ];
  for (const [mode, hash, disposition, cases] of sources) {
    const path = 'playwright_tests/tests/structured-fields.' + mode + '.spec.ts';
    const counts = { active: cases.length, skipped: 0 };
    const source = group?.legacy.find(item => item.path === path);
    for (const records of [toolkit.testFiles, current?.testFiles]) {
      assert.deepEqual(records?.filter(item => item.path === path)
        .map(item => [item.disposition, item.sourceSpecSha256, item.caseInventory]), [[disposition, hash, counts]]);
    }
    assert.deepEqual([source?.sourceSpecSha256, source?.caseInventory], [hash, counts]);
    assert.deepEqual(source?.caseMappings.map(item => [item.sourceLine, item.sourceScenario, item.status, item.coreIds]), cases);
  }
  assert.deepEqual(group.core, [core, mandatory].map(id => ({ lane: 'browser', id })));
  const feature = mapping.features.find(item => item.feature === 'Toolkit field controls');
  for (const contract of [core, mandatory]) {
    assert.deepEqual(inventory.browser.required.filter(item => item.title === contract.title), [contract]);
    assert.deepEqual(feature?.contracts.browser.filter(item => item.title === contract.title), [contract]);
  }
  assert.equal(group.owner.acceptance, 'pending');
  assert.equal(group.consumerAcceptance, 'pending');
});

test('Toolkit field-control crosswalk accounts for all 31 pinned browser scenarios and registers rendered read boundaries', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const inventory = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'toolkit-field-controls-browser-parity');
  /** @type {Array<[string, string, number, 'mapped' | 'partial']>} */
  const expectedSources = [
    ['playwright_tests/tests/field-boundary.negative.spec.ts', '54d1353a3678af3bd968103cc131cb88681ad15056200c63013665616cd64e4f', 2, 'mapped'],
    ['playwright_tests/tests/field-boundary.positive.spec.ts', '713dc86a93adf781a94e26ce7a9d28274a62e7e4ba729e213d45f60f04ba6a4a', 4, 'mapped'],
    ['playwright_tests/tests/field-form.negative.spec.ts', '3517f1ed14691a1b3442b8fe75fa0ad20cdb318ee633e6482fff3eb00be8ad2e', 1, 'mapped'],
    ['playwright_tests/tests/field-form.positive.spec.ts', '2763dd8f0787ca2f3c523fd655e5f1dd56bf78e70303e3a947920e074fde6ab5', 1, 'mapped'],
    ['playwright_tests/tests/mandatory-fields.negative.spec.ts', '7c315b63da74d5cc4ac26fbb4cd0f441c79a1bef7896bfb4c623b7465f58a89a', 11, 'mapped'],
    ['playwright_tests/tests/mandatory-fields.positive.spec.ts', 'c0bb12b9ad7e066b58ea66e9e89290d47007c37efa9d61241bf427c334edd8b0', 9, 'mapped'],
    ['playwright_tests/tests/money-field.negative.spec.ts', '5e7d613c35f0ae63dc9f214b42050123cf6f58f5ed02fe878d0e3642dd1c22c6', 2, 'mapped'],
    ['playwright_tests/tests/money-field.positive.spec.ts', '199a20f24f02f43279e01cc912a27b46e29210e7586bc42b8b1eb8995cd94a18', 1, 'mapped']
  ];
  assert.equal(group?.legacy.length, expectedSources.length);
  let total = 0;
  for (const [path, hash, active, disposition] of expectedSources) {
    const source = group?.legacy.find(item => item.path === path);
    const file = ledger.sources.toolkit.testFiles.find(item => item.path === path);
    assert.equal(source?.sourceSpecSha256, hash, `${path}: pinned source hash`);
    assert.deepEqual(source?.caseInventory, { active, skipped: 0 }, `${path}: pinned active cases`);
    assert.equal(source?.scenarios.length, active, `${path}: ordered source scenarios`);
    assert.equal(source?.caseMappings.length, active, `${path}: one mapping per active scenario`);
    assert.deepEqual(source?.caseMappings.map(item => item.sourceScenario), source?.scenarios, `${path}: mapping order`);
    assert.ok(source?.caseMappings.every(item => ['mapped', 'partial'].includes(item.status) && item.coreIds.length && item.note), `${path}: explicit status, evidence and rationale`);
    assert.equal(file?.sourceSpecSha256, hash);
    assert.equal(file?.caseInventory?.active, active);
    assert.equal(file?.disposition, disposition);
    total += active;
  }
  assert.equal(total, 31);
  assert.equal(group?.legacy.flatMap(item => item.caseMappings).filter(item => item.status === 'mapped').length, 31);
  assert.equal(group?.legacy.flatMap(item => item.caseMappings).filter(item => item.status === 'partial').length, 0);
  const boundaryChecks = [
    {
      polarity: 'positive',
      cases: [
        [9, 'mapped', 'formats pence including zero and negative amounts and preserves date/time values',
          'formats pence including zero and negative amounts and preserves date and time values'],
        [17, 'mapped', 'resolves explicit and persisted dynamic codes and formatted multi-selection'],
        [24, 'mapped', 'retains supported rich text structure, indentation and ordered-list numbering'],
        [35, 'mapped', 'renders plain text literally and preserves text-area line breaks']
      ]
    },
    {
      polarity: 'negative',
      cases: [
        [5, 'mapped', 'omits unrenderable money, absent dates and unknown dynamic codes'],
        [19, 'mapped', 'removes executable rich markup and unsafe attributes while retaining readable text',
          'removes forbidden rich markup and attributes while retaining readable text']
      ]
    }
  ];
  const boundaryIds = [];
  for (const { polarity, cases } of boundaryChecks) {
    const source = group?.legacy.find(item => item.path === `playwright_tests/tests/field-boundary.${polarity}.spec.ts`);
    assert.equal(source?.runner, 'Pinned Toolkit Playwright browser suite at b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc');
    const outcomes = cases.map(([line, status, scenario, title = scenario]) => {
      const id = `Toolkit rendered field read boundaries ${title}`;
      boundaryIds.push(id);
      return [line, status, scenario, [id]];
    });
    assert.deepEqual(source?.caseMappings.map(item => [item.sourceLine, item.status, item.sourceScenario, item.coreIds]), outcomes);
    if (polarity === 'negative') assert.match(source?.caseMappings[1].note ?? '', /execution side-effect sentinel/);
  }
  const boundaryFeature = mapping.features.find(item => item.feature === 'Toolkit rendered field read boundaries');
  assert.deepEqual(boundaryFeature?.contracts.editorUnit, boundaryIds);
  const requiredSpecs = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  for (const id of boundaryIds) {
    assert.equal(inventory.editorUnit.required.filter(item => item === id).length, 1, id);
    assert.equal(requiredSpecs.filter(item => item === id).length, 1, id);
    assert.equal(group?.core.filter(item => item.lane === 'editorUnit' && item.id === id).length, 1, id);
  }
  for (const ref of group?.core ?? []) {
    const title = typeof ref.id === 'string' ? ref.id : ref.id.title;
    const required = ref.lane === 'browser' ? inventory.browser.required.some(item => item.title === title && (typeof ref.id === 'string' || item.projectName === ref.id.projectName))
      : ref.lane === 'editorDrivers' ? inventory.editorDrivers.required.some(item => item.title === title && (typeof ref.id === 'string' || item.projectName === ref.id.projectName))
      : ref.lane === 'editorUnit' ? inventory.editorUnit.required.includes(ref.id)
      : false;
    assert.ok(required, `required Core contract exists: ${ref.lane} ${ref.id}`);
  }
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
  assert.ok(!group?.gaps.some(gap => /rich-markup read case remains partial for the Toolkit execution side-effect sentinel/.test(gap)));
  assert.match(group?.rationale ?? '', /rendered sanitization and the executable-markup side-effect sentinel/);
  assert.ok(!group?.gaps.some(gap => /text-field blur case retains surrounding spaces/.test(gap)));
});

test('Toolkit Case Flag location crosswalk records rendered party and case-level radio selection parity', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const inventory = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const featureMap = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  const sourcePath = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/case-flag/components/select-flag-location/select-flag-location.component.spec.ts';
  const sourceHash = '29704cf4e095687b0861f5cf58224b8483db65e3e4a30eb03c40bc0d7e5fc6e1';
  const sourceScenario = 'should display a radio button for each party (no duplicates) and one for case level';
  const coreId = 'Case flag location rendered contracts renders one radio per party group plus the case-level option and selects the corresponding source entry';
  const group = ledger.groups.find(item => item.id === 'toolkit-case-flag-workflow-parity');
  const source = ledger.sources.toolkit.testFiles.find(item => item.path === sourcePath);
  const legacy = group?.legacy.find(item => item.path === sourcePath);
  const mapping = legacy?.caseMappings.find(item => item.sourceScenario === sourceScenario);
  const featureContracts = featureMap.features.flatMap(feature => feature.contracts?.editorUnit ?? []);

  assert.equal(ledger.sources.toolkit.revision, '64356ad3baa57f6dbb5b40bd946eda80317e2f8a');
  assert.equal(source?.sourceSpecSha256, sourceHash);
  assert.deepEqual(source?.caseInventory, { active: 9, skipped: 0 });
  assert.deepEqual(legacy?.caseInventory, { active: 9, skipped: 0 });
  assert.equal(legacy?.sourceSpecSha256, sourceHash);
  assert.deepEqual(mapping, {
    sourceScenario,
    coreIds: [
      'Case flag location and reference-data contracts excludes unnamed non-case collections and keeps one option per party group',
      coreId
    ],
    status: 'mapped',
    note: 'Core verifies the source component\'s party-group deduplication and case-level option, renders the three labelled radio controls, and clicks each control to verify the exact selected source entry.'
  });
  assert.ok(group?.core.some(item => item.lane === 'editorUnit' && item.id === coreId));
  assert.ok(inventory.editorUnit.required.includes(coreId));
  assert.ok(featureContracts.includes(coreId));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('Toolkit ReadComplexField pins all six declarations and distinguishes repeated render titles', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const requiredSpecs = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/complex/read-complex-field.component.spec.ts';
  const revision = '1323f52f622aa8ca2f3af9adef120edf8124d089';
  const digest = 'e306281d3e23cadbe1d4c9b002aa450c71c05b460638a048bf39701880883fb1';
  const current = ledger.sources.toolkit.sourceOverlays.find(item => item.revision === revision)
    ?.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'toolkit-read-complex-dynamic-hydration');
  const legacy = group?.legacy[0];
  const ids = [
    'Toolkit ReadComplexField wrapper parity forwards the same field to the table for null and default contexts, then switches to raw after initialization',
    'Toolkit ReadComplexField wrapper parity honours a table display parameter and forwards the field and table context to the collection table',
    'Toolkit ReadComplexField wrapper parity registers the readonly complex value by identity in the supplied form group',
    'Toolkit ReadComplexField dynamic-list hydration parity copies parent list items and selected values into dynamic complex children',
  ];

  assert.deepEqual([current?.disposition, current?.caseInventory, current?.sourceSpecSha256], ['mapped', { active: 6, skipped: 0 }, digest]);
  assert.deepEqual([legacy?.path, legacy?.caseInventory, legacy?.sourceSpecSha256], [path, current?.caseInventory, digest]);
  assert.ok(legacy?.runner.endsWith(revision));
  assert.deepEqual(legacy?.caseMappings.map(item => [item.sourceLine, item.status, item.coreIds]), [
    [102, 'mapped', [ids[0]]], [114, 'mapped', [ids[0]]], [126, 'mapped', [ids[0]]],
    [186, 'mapped', [ids[1]]], [273, 'mapped', [ids[2]]], [387, 'mapped', [ids[3]]],
  ]);
  const repeated = legacy?.caseMappings.filter(item => item.sourceScenario === 'should render complex field as table by default');
  assert.deepEqual(repeated?.map(item => item.sourceOccurrence), [1, 2, 3, 4]);
  assert.equal(new Set(repeated?.map(item => item.sourceContext)).size, 4);
  assert.deepEqual(group?.core.map(item => [item.lane, item.id]), ids.map(id => ['editorUnit', id]));
  const feature = mapping.features.find(item => item.feature === 'Toolkit Complex read fields');
  assert.ok(ids.every(id => requiredSpecs.includes(id) && inventory.editorUnit.required.includes(id) && feature?.contracts.editorUnit.includes(id)));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('Toolkit DocumentUrlPipe maps four unique behaviors and records its duplicate source case', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const contracts = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/document/document-url.pipe.spec.ts';
  const source = ledger.sources.toolkit.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'toolkit-document-url-pipe-formatting-crosswalk');
  const sourceSpecSha256 = '7cc251a47f6eff68d32f54b3de0985838e41c204648d743f35b645832d3685a0';
  const legacy = group?.legacy[0];
  const ids = [
    'Document URL pipe migration contracts preserves the legacy formatting contract for Hearing Recording endpoint',
    'Document URL pipe migration contracts preserves the legacy formatting contract for Document Management endpoint',
    'Document URL pipe migration contracts preserves the legacy formatting contract for unmatched Document Management origin',
    'Document URL pipe migration contracts preserves the legacy formatting contract for unmatched Hearing Recording origin',
  ];
  assert.equal(ledger.sources.toolkit.revision, '64356ad3baa57f6dbb5b40bd946eda80317e2f8a');
  assert.match(source?.sourceSpecSha256 ?? '', /^[a-f0-9]{64}$/);
  assert.equal(source?.sourceSpecSha256, sourceSpecSha256);
  assert.equal(legacy?.sourceSpecSha256, sourceSpecSha256);
  assert.equal(legacy?.path, path);
  assert.equal(source?.disposition, 'mapped');
  assert.deepEqual(source?.caseInventory, { active: 5, skipped: 0 });
  assert.deepEqual(legacy?.caseInventory, source?.caseInventory);
  assert.deepEqual(legacy?.caseMappings.map(item => [item.sourceLine, item.status, item.coreIds[0]]), [
    [29, 'mapped', ids[0]], [36, 'mapped', ids[1]], [43, 'mapped', ids[0]],
    [50, 'mapped', ids[2]], [57, 'mapped', ids[3]],
  ]);
  assert.deepEqual(legacy?.caseMappings.filter(item => item.sourceScenario === 'should be replaced with a relative HRS URL')
    .map(item => item.sourceOccurrence), [1, 2]);
  assert.match(legacy?.caseMappings[2]?.note ?? '', /duplicate HRS rewrite assertion/i);
  assert.deepEqual(group?.core.map(item => item.id), ids);
  assert.ok(ids.every(id => contracts.editorUnit.required.includes(id)));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('CommonLib accessibility demo keeps the three cookie-choice scenarios in their own crosswalk', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const contracts = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const path = 'e2e/accessibility/demo.spec.ts';
  const source = ledger.sources.common.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'commonlib-accessibility-cookie-choice-crosswalk');
  const expected = [
    ['cookies — choice banner', 'cookie consent banner has a translated accessible name and a working details link'],
    ['cookies — accept persisted after reload', 'accepting analytics consent stores it for a year and enables opted-in Dynatrace after consent'],
    ['cookies — reject persisted after reload', 'rejecting analytics consent persists false and does not enable Dynatrace'],
  ];
  assert.equal(ledger.sources.common.revision, 'eb3300b6ea5f8a120ca3b72ba5d00cb8593b0d5e');
  assert.deepEqual([source?.sourceSpecSha256, source?.caseInventory, source?.disposition], ['7f751ff0a42d0c7eb07459c31c278c6f2d1af592272eca599de443de4a196083', { active: 15, skipped: 0 }, 'partial']);
  assert.deepEqual(group?.legacy[0]?.caseMappings.map(item => [item.sourceScenario, item.coreIds[0], item.status]), expected.map(([scenario, id]) => [scenario, id, 'partial']));
  assert.ok(group?.legacy[0]?.caseMappings.every(item => /full-page default Axe.*WAVE-like and screen-reader-like/i.test(item.note)));
  assert.ok(group?.gaps?.some(gap => /other twelve active scenarios are cross-referenced in separate groups/i.test(gap)));
  assert.ok(group?.core.every(item => contracts.browser.required.some(required => required.projectName === item.id.projectName && required.title === item.id.title && required.file === item.id.file)));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('CommonLib accessibility demo maps the ten non-cookie and non-user component scenarios as partial', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const contracts = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const path = 'e2e/accessibility/demo.spec.ts';
  const sourceOverlay = ledger.sources.common.sourceOverlays.find(item => item.revision === '6451c0abbc0bfc692dc95cd07c1e4b95877c3033');
  const source = sourceOverlay?.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'commonlib-accessibility-demo-component-crosswalk');
  const allDemoEntries = ledger.groups.flatMap(item => item.legacy.filter(legacy => legacy.path === path));
  const allDemoMappings = allDemoEntries.flatMap(legacy => legacy.caseMappings);
  const expected = [
    ['home — initial components', 7, 1, 'checkbox list instances keep labels and selections independent'],
    ['filter — initial controls', 15, 1, 'CommonLib coverage filter requires a service before persisting to session storage'],
    ['filter — required-service error', 24, 1, 'CommonLib coverage filter requires a service before persisting to session storage'],
    ['filter — applied selection', 34, 1, 'CommonLib coverage filter persists its selected service, urgency and region together'],
    ['navigation — active destinations', 66, 1, 'primary navigation is login-gated, labelled, translated and route-aware'],
    ['terms — awaiting confirmation', 95, 1, 'terms confirmation keeps its translation, review link and confirm event contract'],
    ['terms — accepted', 95, 2, 'terms confirmation keeps its translation, review link and confirm event contract'],
    ['feedback — success and warning banners', 107, 1, 'success and warning banners render distinct messages and assistive labels'],
    ['feedback — validation summary', 115, 1, 'error summary focuses the summary, links to a present field and reports missing targets as text'],
    ['session — visible timeout dialog', 125, 1, 'CommonLib coverage session dialog presents the source timeout content and offset'],
  ];
  const mappings = group?.legacy[0]?.caseMappings ?? [];
  assert.deepEqual([sourceOverlay?.revision, source?.sourceSpecSha256, source?.caseInventory, source?.disposition],
    ['6451c0abbc0bfc692dc95cd07c1e4b95877c3033', '7f751ff0a42d0c7eb07459c31c278c6f2d1af592272eca599de443de4a196083', { active: 15, skipped: 0 }, 'partial']);
  assert.deepEqual([group?.legacy[0]?.runner, group?.legacy[0]?.sourceSpecSha256, group?.legacy[0]?.caseInventory],
    ['Pinned CommonLib Playwright accessibility suite at revision 6451c0abbc0bfc692dc95cd07c1e4b95877c3033', source?.sourceSpecSha256, { active: 15, skipped: 0 }]);
  assert.deepEqual([source?.sourceSpecSha256, source?.caseInventory, source?.disposition],
    ['7f751ff0a42d0c7eb07459c31c278c6f2d1af592272eca599de443de4a196083', { active: 15, skipped: 0 }, 'partial']);
  assert.deepEqual(mappings.map(item => [item.sourceScenario, item.sourceLine, item.sourceOccurrence, item.status, item.coreIds[0]]),
    expected.map(([scenario, line, occurrence, coreId]) => [scenario, line, occurrence, 'partial', coreId]));
  assert.equal(group?.legacy[0]?.caseInventory.active, 15);
  assert.ok(allDemoEntries.every(item => item.sourceSpecSha256 === source?.sourceSpecSha256 && item.caseInventory.active === 15 && item.runner.includes(sourceOverlay.revision)));
  assert.equal(allDemoMappings.length, 15);
  assert.equal(new Set(allDemoMappings.map(item => `${item.sourceScenario}:${item.sourceOccurrence ?? 1}`)).size, 15);
  assert.ok(allDemoMappings.every(item => item.status === 'partial'));
  assert.deepEqual(group?.core.map(item => item.id.title), [...new Set(expected.map(item => item[3]))]);
  assert.ok(group?.core.every(item => contracts.browser.required.some(required =>
    required.projectName === item.id.projectName && required.title === item.id.title && required.file === item.id.file)));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
  assert.ok(group?.gaps?.some(gap => /source WAVE-like and screen-reader-like checks/i.test(gap)));
});

test('CommonLib and Node source revisions record reviewed workflow-only deltas', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  for (const [family, revision] of [['common', 'eb3300b6ea5f8a120ca3b72ba5d00cb8593b0d5e'], ['node', '1e404174151e4c341f527a71d13b61c705cfe039']]) {
    const source = ledger.sources[family];
    assert.equal(source.revision, revision);
    assert.deepEqual(source.reviewedChanges[0].files, ['.github/workflows/codex-review.yml']);
    assert.match(source.reviewedChanges[0].assessment, /workflow-only.*no library behavior changes/i);
    assert.match(source.reviewedChanges[0].assessment, /pull_request_target.*permissions.*secret/i);
  }
  assert.deepEqual(Object.keys(ledger.sources).sort(), ['common', 'node', 'toolkit', 'translation']);
});


test('Toolkit FullAccessView keeps its historical inventory separate from two current tab mappings', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const toolkit = ledger.sources.toolkit;
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/case-viewer/case-full-access-view/case-full-access-view.component.spec.ts';
  const baseline = toolkit.testFiles.find(item => item.path === path);
  const overlay = toolkit.sourceOverlays.find(item => item.revision === 'aa05ad3776c691e94d4665b425302c17fb9fb160');
  const current = overlay?.testFiles.find(item => item.path === path);
  const historical = ledger.groups.find(item => item.id === 'toolkit-full-access-case-viewer-composition')?.legacy.find(item => item.path === path);
  const specialTabs = ledger.groups.find(item => item.id === 'toolkit-full-access-special-tab-ordering')?.legacy.find(item => item.path === path);
  assert.equal(toolkit.revision, '64356ad3baa57f6dbb5b40bd946eda80317e2f8a');
  assert.deepEqual([baseline?.sourceSpecSha256, baseline?.caseInventory, baseline?.disposition],
    ['bc7367ebc1f4e06a6ba2f9973fa5d4d87169682bf0c4dc52187126623b9c646c', { active: 81, skipped: 9 }, 'partial']);
  assert.deepEqual([current?.sourceSpecSha256, current?.caseInventory, current?.disposition],
    ['9694a63ae74f64c24f81df7c50f131d96a67f90181dc34eb1cd7926bf52ffc45', { active: 83, skipped: 9 }, 'partial']);
  assert.equal(historical?.sourceSpecSha256, baseline?.sourceSpecSha256);
  assert.deepEqual(historical?.scenarios.filter(scenario => /should (set error|not set error)/.test(scenario)), [
    'should set error and emit value for non-401/403 status codes',
    'should not set error or emit value for 401/403 status codes'
  ]);
  assert.deepEqual(historical?.caseMappings.map(({ sourceScenario, sourceLine, status }) => [sourceScenario, sourceLine, status]),
    [
      ['should contain a print link', 1185, 'mapped'],
      ['should set error and emit value for non-401/403 status codes', 962, 'partial'],
      ['should not set error or emit value for 401/403 status codes', 978, 'mapped']
    ]);
  assert.ok(historical?.caseMappings[0]?.coreIds.includes('Full-access case viewer rendered contracts links Print to the printer for the current case'));
  assert.equal(specialTabs?.sourceSpecSha256, current?.sourceSpecSha256);
  assert.deepEqual(specialTabs?.caseInventory, current?.caseInventory);
  assert.deepEqual(specialTabs?.caseMappings.map(({ sourceScenario, status }) => [sourceScenario, status]), [
    ['should retain CCD special-tab positions and only prepend missing special tabs', 'mapped'],
    ['should render all CCD-supplied special tabs in their CCD order without fallback duplicates', 'mapped'],
  ]);
  const draftDelete = ledger.groups.find(item => item.id === 'toolkit-full-access-draft-delete-confirmation');
  const source = draftDelete?.legacy.find(item => item.path === path);
  const contracts = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  assert.equal(source?.sourceSpecSha256, current?.sourceSpecSha256);
  assert.deepEqual(source?.caseInventory, current?.caseInventory);
  assert.deepEqual(source?.caseMappings.map(({ sourceScenario, sourceLine, status }) => [sourceScenario, sourceLine, status]), [
    ['should trigger the delete case event when delete case button is clicked', 1049, 'mapped'],
    ['should not trigger the delete case event when cancel button is clicked', 1062, 'mapped']
  ]);
  assert.deepEqual(source?.scenarios, source?.caseMappings.map(item => item.sourceScenario));
  for (const mapping of source?.caseMappings ?? []) {
    for (const id of mapping.coreIds) {
      assert.ok(typeof id === 'string'
        ? contracts.editorUnit.required.includes(id)
        : contracts.editorDrivers.required.some(required => required.projectName === id.projectName
          && required.title === id.title && required.file === id.file));
    }
  }
  assert.deepEqual(draftDelete?.core.map(({ lane, id }) => JSON.stringify([lane, id])).sort(),
    source?.caseMappings.flatMap(mapping => mapping.coreIds.map(id =>
      JSON.stringify([typeof id === 'string' ? 'editorUnit' : 'editorDrivers', id]))).sort());
});

test('Toolkit FullAccess host-control visibility records skipped source and additive Core coverage', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const sourcePath = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/case-viewer/case-full-access-view/case-full-access-view.component.spec.ts';
  const source = ledger.sources.toolkit.sourceOverlays.find(item => item.revision === 'b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc')
    ?.testFiles.find(item => item.path === sourcePath);
  const group = ledger.groups.find(item => item.id === 'toolkit-full-access-host-control-visibility');
  const mapped = group?.legacy.find(item => item.path === sourcePath);
  const contractId = 'Full-access case viewer rendered contracts hides print and event controls when the host disables both inputs';
  const contracts = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const required = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const evidence = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  assert.deepEqual([source?.sourceSpecSha256, source?.caseInventory, source?.disposition],
    ['9694a63ae74f64c24f81df7c50f131d96a67f90181dc34eb1cd7926bf52ffc45', { active: 83, skipped: 9 }, 'partial']);
  assert.deepEqual(mapped?.caseMappings.map(({ sourceScenario, sourceLine, status, coreIds }) => [sourceScenario, sourceLine, status, coreIds]), [
    ['should not display print and event selector if disabled via inputs', 3468, 'skipped', []]
  ]);
  assert.match(mapped?.caseMappings[0]?.note ?? '', /inside xdescribe and excluded from active parity counts/);
  assert.match(group?.rationale ?? '', /additive Core coverage.*inside xdescribe.*not claimed as active-source parity/);
  assert.match(group?.gaps?.[0] ?? '', /source scenario is skipped.*Core host-control assertion is additive coverage/);
  assert.deepEqual(group?.core, [{ lane: 'editorUnit', id: contractId }]);
  assert.ok(contracts.editorUnit.required.includes(contractId));
  assert.ok(required.includes(contractId));
  assert.ok(evidence.features.find(item => item.feature === 'Case viewer: route and access behavior')?.contracts.editorUnit.includes(contractId));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('Toolkit current-master DateTimePicker cases retain exact rendered mappings and weak-source dispositions', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/datetime-picker/datetime-picker-component.spec.ts';
  const toolkit = ledger.sources.toolkit;
  const baseline = toolkit.testFiles.find(item => item.path === path);
  const source = toolkit.sourceOverlays.find(item => item.revision === 'b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc')
    ?.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'toolkit-datetime-picker-rendered-parity');
  const mappings = group?.caseMappings ?? [];
  const contracts = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const required = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const renderedId = 'DateTimePicker rendered migration contracts opens the real picker, renders Monday-first dates, and saves selected date and seconds to the form control';
  const focusOutId = 'DateTimePicker rendered migration contracts normalizes a valid focusOut value to the saved ISO date-time form value';
  const yearSelectionId = 'DateTimePicker overlay selection parity selects a year, month and day from the visible multi-year picker and updates the owning form';
  const dateOnlyId = 'DateTimePicker overlay selection parity opens a date-only field without a time panel and confirms the configured date format';
  const accessibleId = 'Toolkit date-time field exposes its configured format in the accessible description';
  const caseFieldFormatId = 'DateTimePicker rendered migration contracts derives parse, display and input formats from the CaseField entry format';
  const dateIds = [
    'DateTimePicker rendered migration contracts opens the overlay through the picker API without using the toggle',
    'DateTimePicker rendered migration contracts applies the current date format when the input receives focus',
    'DateTimePicker rendered migration contracts applies the current date format when the picker opens',
    'DateTimePicker rendered migration contracts applies the field minimum and maximum dates to the rendered calendar'
  ];
  const spec = readFileSync(new URL('./editor/datetime-picker-rendered-parity.spec.ts', import.meta.url), 'utf8');
  const overlaySpec = readFileSync(new URL('./editor/datetime-picker-selection-parity.spec.ts', import.meta.url), 'utf8');
  assert.equal(toolkit.revision, '64356ad3baa57f6dbb5b40bd946eda80317e2f8a');
  assert.deepEqual([baseline?.sourceSpecSha256, baseline?.caseInventory, baseline?.disposition],
    ['25c0efe97df7f90b1c8540cfa94cc0f7a697674e96613687d088a30a95640d50', { active: 18, skipped: 2 }, 'mapped']);
  assert.deepEqual([source?.sourceSpecSha256, source?.caseInventory, source?.disposition],
    ['833496446c581936e7625c204d2455dd9acfb9585ac21915a181f6bddde71d23', { active: 19, skipped: 2 }, 'mapped']);
  assert.match(group?.contract, /malformed-format comparison and duplicate weak focusOut assertion are retired/i);
  assert.match(group?.contract, /format derivation from a source-shaped CaseField/i);
  assert.equal(group?.legacy[0]?.sourceSpecSha256, source?.sourceSpecSha256);
  assert.equal(mappings.length, 21);
  const mappingFor = (scenario, occurrence = 0) => mappings.filter(item => item.sourceScenario === scenario)[occurrence];
  const assertMapped = (scenario, ids) => {
    const mapped = mappingFor(scenario);
    assert.equal(mapped?.status, 'mapped', scenario);
    assert.deepEqual(mapped?.coreIds, ids, scenario);
  };
  assertMapped('should create with no issuee via constructor', [
    'Editor datetime component renders the real editor template and opens the calendar'
  ]);
  assertMapped('should initialize with a date value', [renderedId]);
  assertMapped('should expose the field name as the accessible label and the entry format as its description', [
    accessibleId,
    'Angular 22 Core DateTimePicker rendered contracts translates the label and optional suffix in the source field-label contract',
    'Angular 22 Core DateTimePicker rendered contracts keeps pre-translated optional labels and appends the translated suffix',
    'Angular 22 Core DateTimePicker rendered contracts translates non-optional display contexts without adding a suffix'
  ]);
  assertMapped('should set datetime format when input clicked', [dateIds[1]]);
  assertMapped('should set datetime format when datetime picker opened', [dateIds[2]]);
  assertMapped('should open view when datetime picker opened', [dateIds[0]]);
  assertMapped('should be able to change the format via caseField', [caseFieldFormatId]);
  assert.match(mappingFor('should be able to change the format via caseField').note,
    /source-shaped CaseField.*Material parse\/display formats.*rendered input value/i);
  assertMapped('should open view when toggle clicked', [renderedId]);
  assertMapped('should be able to confirm the selected datetime', [renderedId, 'DateTimePicker rendered migration contracts formats a confirmed calendar selection with custom separators']);
  assertMapped('should be able to change the selected date', [renderedId]);
  assertMapped('should render weekday headings from Monday to Sunday', [renderedId]);
  assertMapped('should be able to confirm datepicker concurs with formatting', ['DateTimePicker rendered migration contracts formats a confirmed calendar selection with custom separators']);
  assertMapped('should be able to confirm datepicker concurs with formatting for field_type Date', [dateOnlyId]);
  assertMapped('should update the selected seconds', [renderedId]);
  assertMapped('should be able to change the selected year, month and date', [yearSelectionId]);
  assertMapped('should set the correct maximum and minimum', [dateIds[3]]);
  const validFocusOut = mappingFor('should set the correct formatted value in dateControl on focusOut', 0);
  const duplicateFocusOut = mappingFor('should set the correct formatted value in dateControl on focusOut', 1);
  const malformedFormat = mappingFor('should be able to confirm datepicker formatting is wrong');
  const typedChangeId = 'Angular 22 Core DateTimePicker rendered contracts emits a normalized typed value before focus-out without duplicate output';
  assert.equal(validFocusOut.status, 'mapped');
  assert.deepEqual(validFocusOut.coreIds, [focusOutId, typedChangeId]);
  assert.match(validFocusOut.note, /source template binds dateChange to valueChanged/);
  assert.equal(duplicateFocusOut.status, 'retired');
  assert.deepEqual(duplicateFocusOut.coreIds, []);
  assert.match(duplicateFocusOut.note, /does not assert the component value or emission/i);
  assert.equal(malformedFormat.status, 'retired');
  assert.deepEqual(malformedFormat.coreIds, []);
  assert.match(malformedFormat.note, /never assigned to the component.*asserts no component behavior/i);
  assert.equal(mappings.filter(item => item.status === 'gap').length, 0);
  assert.equal(mappings.filter(item => item.status === 'retired').length, 2);
  assert.equal(mappings.filter(item => item.status === 'partial').length, 0);
  assert.equal(mappings.filter(item => item.status === 'skipped').length, 2);
  assert.ok(group.core.some(item => item.lane === 'editorUnit' && item.id === renderedId));
  assert.ok(group.core.some(item => item.lane === 'editorUnit' && item.id === focusOutId));
  assert.ok(group.core.some(item => item.lane === 'editorUnit' && item.id === typedChangeId));
  assert.ok(group.core.some(item => item.lane === 'browser' && item.id?.title === accessibleId));
  for (const id of dateIds) {
    assert.ok(group.core.some(item => item.lane === 'editorUnit' && item.id === id));
    assert.ok(contracts.editorUnit.required.includes(id));
  }
  assert.ok(contracts.editorUnit.required.includes(renderedId));
  assert.ok(contracts.editorUnit.required.includes(focusOutId));
  assert.ok(contracts.editorUnit.required.includes(yearSelectionId));
  assert.ok(contracts.editorUnit.required.includes(dateOnlyId));
  assert.ok(contracts.editorUnit.required.includes(caseFieldFormatId));
  assert.ok(required.includes(caseFieldFormatId));
  assert.ok(group?.core.some(item => item.lane === 'editorUnit' && item.id === caseFieldFormatId));
  const dateFeature = mapping.features.find(item => item.feature === 'Toolkit date-time field');
  for (const id of [...dateIds, renderedId, focusOutId, yearSelectionId, dateOnlyId, caseFieldFormatId]) assert.ok(dateFeature?.contracts.editorUnit.includes(id));
  assert.ok(dateFeature?.contracts.browser.some(item => item.title === accessibleId));
  assert.match(spec, /input\[aria-label="Second"\]/);
  assert.match(spec, /button\[aria-label="Increase second"\]/);
  assert.match(spec, /expect\(host\.pickerSelection\.seconds\(\)\)\.toBe\(14\)/);
  assert.match(spec, /await userEvent\.click\(targetDay!\)/);
  assert.match(spec, /await userEvent\.click\(confirm\)/);
  assert.match(overlaySpec, /selects a year, month and day from the visible multi-year picker/);
  assert.match(overlaySpec, /opens a date-only field without a time panel/);
  assert.match(group?.rationale ?? '', /non-default format derived from a source-shaped CaseField.*malformed-format assertion.*retired.*empty-focusOut assertion.*retired/i);
  assert.match(spec, /derives parse, display and input formats from the CaseField entry format/);
  assert.match(spec, /expect\(host\.dateTimeEntryFormat\)\.toBe\(caseFieldFormat\)/);
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('Toolkit RichText writer maps all pinned source cases once across the existing parity groups', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const contracts = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const required = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const evidence = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  const richTextComponentSpec = readFileSync(new URL('../projects/core-lib/case/editor-source/lib/shared/components/palette/rich-text-area/write-rich-text-area-field.component.spec.ts', import.meta.url), 'utf8');
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/rich-text-area/write-rich-text-area-field.component.spec.ts';
  const sourceHash = '617f0ef96e8b97893efd92b64e97ab33c5893fc36d7d2beaba8902f76949b699';
  const feature = evidence.features.find(item => item.feature === 'Case editor: rich text');
  const groupCounts = new Map([
    ['toolkit-rich-text-value-normalization-and-safety', 11],
    ['toolkit-rich-text-visible-safety-parity', 11],
    ['toolkit-rich-text-empty-paragraph-parity', 5],
    ['toolkit-rich-text-toolbar-accessibility-and-formatting', 77],
    ['toolkit-rich-text-word-normalisation-parity', 5],
    ['toolkit-rich-text-word-heading-parity', 7],
    ['toolkit-rich-text-word-paste-browser-contracts', 24]
  ]);
  const sourceFile = ledger.sources.toolkit.sourceOverlays
    .find(item => item.revision === 'b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc')?.testFiles.find(item => item.path === path);
  const identicalEarlierSource = ledger.sources.toolkit.sourceOverlays
    .find(item => item.revision === '1323f52f622aa8ca2f3af9adef120edf8124d089')?.testFiles.find(item => item.path === path);
  assert.deepEqual([identicalEarlierSource?.sourceSpecSha256, identicalEarlierSource?.caseInventory, identicalEarlierSource?.disposition],
    [sourceHash, { active: 140, skipped: 0 }, 'mapped']);
  const allMappings = [];
  for (const [groupId, expectedCount] of groupCounts) {
    const group = ledger.groups.find(item => item.id === groupId);
    const source = group?.legacy.find(item => item.path === path);
    assert.equal(source?.caseMappings.length, expectedCount, `${groupId} source mapping count`);
    assert.deepEqual(source?.scenarios, source?.caseMappings.map(item => item.sourceScenario), `${groupId} scenarios match mappings`);
    assert.equal(source?.sourceSpecSha256, sourceHash);
    assert.deepEqual(source?.caseInventory, { active: 140, skipped: 0 });
    assert.ok(source?.caseMappings.every(item => item.status === 'mapped'), `${groupId} has no partial or unproven mappings`);
    for (const mapping of source?.caseMappings ?? []) {
      assert.ok(mapping.coreIds.length > 0, `${groupId}:${mapping.sourceLine} has a Core contract`);
      for (const id of mapping.coreIds) {
        assert.ok(group?.core.some(item => item.lane === 'editorUnit' && item.id === id), `${id} is registered by ${groupId}`);
        assert.ok(contracts.editorUnit.required.includes(id), `${id} is in contracts.json`);
        assert.ok(required.includes(id), `${id} is in required-specs.json`);
        assert.ok(feature?.contracts.editorUnit.includes(id), `${id} is in rich-text feature evidence`);
      }
      allMappings.push({ groupId, mapping });
    }
    assert.equal(group?.owner.acceptance, 'pending');
    assert.equal(group?.consumerAcceptance, 'pending');
  }

  assert.deepEqual([sourceFile?.sourceSpecSha256, sourceFile?.caseInventory, sourceFile?.disposition], [
    sourceHash, { active: 140, skipped: 0 }, 'mapped'
  ]);
  assert.equal(ledger.sources.toolkit.upstreamSnapshot.currentMaster, 'befe384f55ac08123c3f81fe30cbdabc784fe0f0');
  assert.equal(allMappings.length, 140);
  assert.equal(new Set(allMappings.map(({ mapping }) => mapping.sourceLine)).size, 140, 'source lines are unique across groups');
  assert.equal(new Set(allMappings.map(({ mapping }) => mapping.sourceScenario)).size, 140, 'source titles are unique across groups');
  assert.ok(allMappings.every(({ mapping }) => Number.isInteger(mapping.sourceLine) && mapping.sourceLine > 0));

  const exceptions = [
    [166, 'should initialise formControl with Docmosis-compatible HTML', ['Rich text migration contract initializes legacy semantic HTML with Docmosis markup and rendered emphasis']],
    [170, 'should render existing legacy semantic formatting correctly', ['Rich text migration contract initializes legacy semantic HTML with Docmosis markup and rendered emphasis']],
    [183, 'should convert legacy semantic formatting tags to Docmosis-compatible tags', ['Rich text editor migrated behavior preserves supported Docmosis inline formatting and removes arbitrary markup']],
    [209, 'should emit non-breaking spaces for blank paragraphs so Docmosis retains carriage returns', ['Rich text migration contract preserves intentional blank paragraphs in the saved form value']],
    [218, 'should keep an empty rich-text paragraph editable', ['Rich text empty paragraph parity keeps an empty rich-text paragraph editable']],
    [2977, 'should continue to normalise adjacent Markdown reference syntax', ['Rich text migration contract normalises adjacent lowercase Markdown references through the mounted case editor']]
  ];
  for (const [line, title, ids] of exceptions) {
    const found = allMappings.filter(({ mapping }) => mapping.sourceLine === line);
    assert.equal(found.length, 1, `exception source line ${line} occurs once`);
    assert.deepEqual([found[0].mapping.sourceScenario, found[0].mapping.coreIds], [title, ids]);
  }
  const exceptionLines = new Set(exceptions.map(([line]) => line));
  for (const { mapping } of allMappings) {
    if (exceptionLines.has(mapping.sourceLine)) continue;
    assert.deepEqual(mapping.coreIds, [`WriteRichTextAreaFieldComponent ${mapping.sourceScenario}`],
      `source case ${mapping.sourceLine} uses its exact-title Core contract`);
  }
  assert.match(richTextComponentSpec, /it\('should add a formControl linked to the field ID to the formGroup'/);
  assert.match(richTextComponentSpec, /expect\(formGroup\.controls\[FIELD_ID\]\)\.toBeTruthy\(\)/);
});

test('Toolkit StaffUser writer maps the exact 300ms search debounce boundary', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const contracts = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const featureEvidence = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/staff-user/write-staff-user-field.component.spec.ts';
  const source = ledger.sources.toolkit.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'toolkit-staff-user-writer-parity');
  const mapping = group?.legacy.find(item => item.path === path)?.caseMappings.find(item => item.sourceScenario === 'should wait for more than two characters and 300ms before searching');
  const id = 'Staff-user writer ownership and reference journeys waits 300ms after a qualifying StaffUser query before searching';
  const feature = featureEvidence.features.find(item => item.feature === 'Case editor: staff user');
  assert.equal(source?.sourceSpecSha256, '13cd8eab2ce40344acbc601e68f4bf6dde5611ca54f475f9917b69ba3b0a5ef3');
  assert.deepEqual(source?.caseInventory, { active: 40, skipped: 0 });
  assert.equal(mapping?.sourceLine, 446);
  assert.equal(mapping?.status, 'mapped');
  assert.deepEqual(mapping?.coreIds, [id]);
  assert.ok(contracts.editorUnit.required.includes(id));
  assert.ok(feature?.contracts.editorUnit.includes(id));
  assert.ok(group?.core.some(item => item.lane === 'editorUnit' && item.id === id));
});

test('Toolkit StaffUser writer maps persisted-value cleanup for an empty control on blur', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const contracts = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const featureEvidence = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/staff-user/write-staff-user-field.component.spec.ts';
  const source = ledger.sources.toolkit.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'toolkit-staff-user-writer-parity');
  const mapping = group?.legacy.find(item => item.path === path)?.caseMappings.find(item => item.sourceScenario === 'should clear persisted values when the control has no value');
  const id = 'Staff-user writer ownership and reference journeys clears persisted StaffUser values on blur when the control has no value';
  const feature = featureEvidence.features.find(item => item.feature === 'Case editor: staff user');
  assert.equal(source?.sourceSpecSha256, '13cd8eab2ce40344acbc601e68f4bf6dde5611ca54f475f9917b69ba3b0a5ef3');
  assert.deepEqual(source?.caseInventory, { active: 40, skipped: 0 });
  assert.equal(mapping?.status, 'mapped');
  assert.deepEqual(mapping?.coreIds, [id]);
  assert.ok(contracts.editorUnit.required.includes(id));
  assert.ok(feature?.contracts.editorUnit.includes(id));
  assert.ok(group?.core.some(item => item.lane === 'editorUnit' && item.id === id));
});

test('Toolkit dynamic read-field inventory maps all 22 pinned pipe and renderer cases', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const contracts = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const featureEvidence = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'toolkit-dynamic-choice-read-parity');
  const expected = /** @type {const} */ ([
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/dynamic-list/dynamic-list.pipe.spec.ts', '4662f5c2c80e51123e352c7a36ae47e479e770006821e8c01bbe430bb873abf4', 4],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/dynamic-list/read-dynamic-list-field.component.spec.ts', 'ae26dc59615e953714ae2f3b70916e8a4709e93cacfa1e76ef188fdd90b56fe1', 4],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/dynamic-multi-select-list/read-dynamic-multi-select-list-field.component.spec.ts', '07e5d527a9375d6b962027fd6e6b80d2a5c36491d84dc328fa9f25a2eee534b8', 5],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/dynamic-radio-list/dynamic-radio-list.pipe.spec.ts', '42ff6dc93b4dc5cfaed8bb8e3f783c1a60252c28b180b0227c5fddb001fd53aa', 4],
    ['projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/dynamic-radio-list/read-dynamic-radio-list-field.component.spec.ts', 'b5d5332d1c9629c66dab0cfccae0d2eec6d20e112ef1762e0aadf3f366b7127e', 5]
  ]);
  const ids = group?.core.map(item => item.id) ?? [];
  const emptyFormattedSelectionId = 'DynamicMultiSelect read-field parity applies an empty formatted fallback and renders no choices when case value is null';
  const feature = featureEvidence.features.find(item => item.feature === 'Toolkit dynamic read fields');
  let activeCases = 0;
  assert.equal(ledger.sources.toolkit.revision, '64356ad3baa57f6dbb5b40bd946eda80317e2f8a');
  assert.equal(group?.legacy.length, expected.length);
  for (const [path, hash, active] of expected) {
    const inventorySource = ledger.sources.toolkit.testFiles.find(item => item.path === path);
    const source = group.legacy.find(item => item.path === path);
    assert.deepEqual([inventorySource?.sourceSpecSha256, inventorySource?.caseInventory, inventorySource?.disposition],
      [hash, { active, skipped: 0 }, 'mapped'], path);
    assert.deepEqual([source?.sourceSpecSha256, source?.caseInventory, source?.scenarios.length, source?.caseMappings.length],
      [hash, { active, skipped: 0 }, active, active], path);
    assert.deepEqual(source?.caseMappings.map(item => item.sourceScenario), source?.scenarios, path);
    assert.ok(source?.caseMappings.every(item => item.status === 'mapped' && item.coreIds.length === 1 && ids.includes(item.coreIds[0])), path);
    activeCases += active;
  }
  assert.equal(activeCases, 22);
  assert.equal(new Set(ids).size, 23);
  assert.ok(ids.includes(emptyFormattedSelectionId), 'empty formatted-array behavior is tracked as additive Core evidence');
  assert.ok(group?.legacy.flatMap(source => source.caseMappings).every(mapping => !mapping.coreIds.includes(emptyFormattedSelectionId)),
    'the additive empty-array contract is not counted as a Toolkit source scenario');
  assert.ok(ids.every(id => contracts.editorUnit.required.includes(id)));
  assert.deepEqual(feature?.contracts.editorUnit, ids);
  assert.ok(group?.evidence.includes('https://github.com/hmcts/ccd-case-ui-toolkit/blob/b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc/projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/dynamic-multi-select-list/read-dynamic-multi-select-list-field.component.ts'));
  assert.match(group?.rationale ?? '', /derived from the pinned component implementation \(SHA-256 f74a725394b98867e3046a6c92787f7663a4cedee5246ddd085911adcfb56ada\)/);
  assert.match(group?.rationale ?? '', /shared CaseField setter canonicalizes the empty dynamic selection to null/);
  assert.match(group?.gaps.join(' '), /overwrite.*caseField\.value.*`F` before the assertion/i);
  assert.match(group?.gaps.join(' '), /pinned Toolkit spec asserts a non-empty formatted-value fallback but not an empty array/i);
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});


test('all pinned CommonLib FindService occurrences map to required public outcomes', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'common-find-service-selection-and-form-state');
  const [source] = group.legacy;
  const overlay = ledger.sources.common.sourceOverlays
    .find(item => item.revision === '1594ec65f6262368fb7e013c773961dd59aecf81')
    .testFiles.find(item => item.path === source.path);
  const expectedOccurrences = [
    [70, "should create"],
    [75, "should sort options alphabetically"],
    [81, "should all the default option if it exists"],
    [93, "addService method should add new row in the selected services"],
    [105, "should call removeAllSelectedValues,addSelectedServiceToForm, and emit serviceFieldChanged event when enableAddButton is false and maxSelected is 1"],
    [123, "should set tempSelectedService when enableAddButton is true or maxSelected is greater than 1"],
    [142, "should clear the form array"],
    [154, "should add a FormControl to the form array"],
    [164, "should remove the selected option from the form array and emit serviceFieldChanged event"],
    [180, "should not remove any options if the selected option is not in the form array"],
    [195, "should remove all formArrays and make isSelectedAll = true"],
    [212, "should select all options and emit serviceFieldChanged event when the option has a selectAll property"],
    [234, "should add a single option and emit serviceFieldChanged event when the option does not have a selectAll property"],
    [250, "should remove all the selectedValues add then add a single option and emit serviceFieldChanged event when the option does not have a selectAll property and isSelectAll = true"],
    [279, "should reset the search term on each formSubmissionEvent$"],
    [285, "should unsubscribe on ngOnDestroy"],
  ];

  assert.equal(source.path, 'projects/exui-common-lib/src/lib/components/find-service/find-service.component.spec.ts');
  assert.equal(source.sourceSpecSha256, '8a665146925fd109e5971f2eafb0ebd4e52d6e82d09b5a00d792dbd8f17f6177');
  assert.deepEqual(source.caseInventory, { active: 16, skipped: 0 });
  assert.deepEqual(source.caseMappings.map(item => [item.sourceLine, item.sourceScenario]), expectedOccurrences);
  assert.deepEqual(source.scenarios, expectedOccurrences.map(([, title]) => title));
  assert.equal(overlay.sourceSpecSha256, source.sourceSpecSha256);
  assert.deepEqual(overlay.caseInventory, source.caseInventory);
  assert.equal(overlay.disposition, 'mapped');

  const serviceControls = 'FindService exposes the service label, native disabling, Add and the Select All display tag';
  const orderedOptions = 'FindService renders supplied service options in alphabetical order';
  const defaultTransition = 'default service selection clears and repopulates the FormArray through public transitions';
  const pointerAdd = 'service selection adds a pointer-selected service and clears the search';
  const singleCommit = 'single service selection commits immediately and keeps its text on submission';
  const singleReplacement = 'single selection replaces the previous value without an Add button';
  const stagedSelection = 'FindService stages an option without changing or emitting the populated form before Add';
  const removeAll = 'removing select all empties the form and restores suggestions';
  const removeAllEvent = 'removing Select All clears the service form and emits exactly once after the form and tags update';
  const removeSelected = 'service selection excludes selected options and restores a removed option';
  const removeAbsent = 'FindService leaves the selected services unchanged when the removed option is absent';
  const replaceAll = 'select all writes concrete unique service keys and a concrete choice replaces all';
  const submissionLifecycle = 'service submission clears a draft term, keeps an immediate single selection and unsubscribes on destroy';
  const expectedDestinations = new Map([
    [70, [serviceControls]],
    [75, [orderedOptions]],
    [81, [defaultTransition]],
    [93, [defaultTransition, pointerAdd]],
    [105, [singleCommit, singleReplacement]],
    [123, [stagedSelection]],
    [142, [removeAll, removeAllEvent]],
    [154, [stagedSelection, defaultTransition]],
    [164, [removeSelected, serviceControls]],
    [180, [removeAbsent]],
    [195, [removeAll, removeAllEvent]],
    [212, [replaceAll, serviceControls]],
    [234, [pointerAdd]],
    [250, [replaceAll, serviceControls]],
    [279, [submissionLifecycle]],
    [285, [submissionLifecycle]],
  ]);
  const sameId = (left, right) => JSON.stringify(left) === JSON.stringify(right);
  for (const occurrence of source.caseMappings) {
    assert.equal(occurrence.status, 'mapped', occurrence.sourceScenario);
    assert.deepEqual(occurrence.coreIds.map(id => typeof id === 'string' ? id : id.title),
      expectedDestinations.get(occurrence.sourceLine), occurrence.sourceScenario);
    for (const id of occurrence.coreIds) {
      const ref = group.core.find(item => sameId(item.id, id));
      assert.ok(ref, occurrence.sourceScenario);
      assert.ok(inventory[ref.lane].required.some(requiredId => sameId(requiredId, id)), occurrence.sourceScenario);
    }
  }
});

test('CommonLib RefData streams and Toolkit Email registration map to required contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const required = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const featureMap = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  const requireMapped = (groupId, sourceScenario, id, lane) => {
    const group = ledger.groups.find(item => item.id === groupId);
    const scenario = group?.legacy.flatMap(source => source.caseMappings || []).find(item => item.sourceScenario === sourceScenario);
    assert.equal(scenario?.status, 'mapped', sourceScenario);
    assert.ok(scenario?.coreIds.includes(id), sourceScenario);
    assert.ok(group?.core.some(item => item.lane === lane && item.id === id), groupId + ':' + id);
    assert.ok(required[lane].required.includes(id), id);
  };
  const refData = [
    ['should return an observable of RefDataRegion[]', "CommonLib RefData regions stream forwards the supplied region records"],
    ['should return an observable of RefDataHMCTSService[]', "CommonLib RefData services stream forwards the supplied service records"],
  ];
  for (const [sourceScenario, id] of refData) requireMapped('common-ref-data-service-streams', sourceScenario, id, 'refDataUnit');
  requireMapped('toolkit-email-readonly-renderer-parity', 'should register readonly case field value with form group', "Email read-only field migration contracts registers readonly case field value with form group", 'editorUnit');
  for (const [featureName, lane, idsToFind] of [
    ['Reference data requests and cache', 'refDataUnit', ["CommonLib RefData regions stream forwards the supplied region records", "CommonLib RefData services stream forwards the supplied service records"]],
    ['Case editor: fields and forms', 'editorUnit', ["Email read-only field migration contracts registers readonly case field value with form group"]],
  ]) {
    const feature = featureMap.features.find(item => item.feature === featureName);
    const contracts = Reflect.get(feature?.contracts ?? {}, String(lane));
    for (const id of idsToFind) assert.ok(Array.isArray(contracts) && contracts.includes(id), featureName + ':' + id);
  }
});

test('the current Toolkit case-viewer inventory matches the required source cases', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const required = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/case-viewer/case-viewer.component.spec.ts';
  const overlay = ledger.sources.toolkit.sourceOverlays.find(item => item.revision === '1323f52f622aa8ca2f3af9adef120edf8124d089');
  const file = overlay?.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'toolkit-current-case-viewer-input');
  const pinned = group?.legacy.find(item => item.path === path);

  assert.equal(file?.disposition, 'mapped');
  assert.equal(file?.sourceSpecSha256, pinned?.sourceSpecSha256);
  assert.deepEqual(file?.caseInventory, { active: 10, skipped: 0 });
  assert.deepEqual(pinned?.caseInventory, file.caseInventory);
  assert.deepEqual(pinned?.caseMappings.map(item => item.sourceScenario), pinned?.scenarios);
  assert.equal(new Set(pinned.caseMappings.map(item => item.sourceScenario)).size, file.caseInventory.active);
  const editorIds = new Set(required.editorUnit.required);
  assert.ok(pinned.caseMappings.every(item =>
    item.status === 'mapped' && item.coreIds.length > 0 && item.coreIds.every(id => editorIds.has(id))));
});

test('CommonLib ServiceMessages and Toolkit FieldTypeSanitiser map their pinned scenarios', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const required = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const featureMap = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  const commonId = 'CommonLib service-message date-window parity does not render a message with a malformed start date and exposes the warning';
  const commonPath = 'projects/exui-common-lib/src/lib/components/service-messages/service-messages.component.spec.ts';
  const commonSource = ledger.sources.common.testFiles.find(item => item.path === commonPath);
  const commonGroup = ledger.groups.find(item => item.id === 'common-service-message-date-window-rendering');
  const commonPinned = commonGroup?.legacy.find(item => item.path === commonPath && item.sourceSpecSha256 ===
    '39449d1c9a749d928100e5ee42908274d53d9df842a099fd6857c2b88ef99581');
  assert.deepEqual([commonSource?.disposition, commonSource?.sourceSpecSha256, commonSource?.caseInventory], [
    'mapped', '39449d1c9a749d928100e5ee42908274d53d9df842a099fd6857c2b88ef99581', { active: 14, skipped: 0 }
  ]);
  const featureBrowserId = {
    projectName: 'chromium',
    title: 'L1 date windows exclude future, expired and exact-start messages while including the exact end',
    feature: 'service-messages'
  };
  const dateWindowBrowser = { ...featureBrowserId, file: 'tests/browser/service-messages/service-messages.spec.mjs' };
  const reversedRangeId = 'CommonLib service-message date-window parity does not render a message when its start is later than its end and exposes the warning';
  const unboundedWindowId = 'CommonLib service-message date-window parity renders messages with no date bounds or either single date bound';
  assert.deepEqual(commonPinned?.caseMappings.map(item => [item.sourceScenario, item.sourceLine, item.status, item.coreIds]), [
    ['should show error message if start date or end date is not well formed', 230, 'mapped', [commonId]],
    ['should filter out message if start date is in the future', 88, 'mapped', [dateWindowBrowser]],
    ['should show message when no start date or end date provided', 112, 'mapped', [unboundedWindowId]],
    ['should show message when no start date provided', 126, 'mapped', [unboundedWindowId]],
    ['should show message when no end date provided', 141, 'mapped', [unboundedWindowId]],
    ['should filter out message if end date is in the past', 156, 'mapped', [dateWindowBrowser]],
    ['should filter out message if start date is greater than end date', 172, 'mapped', [reversedRangeId]],
    ['should filter out message if date format is wrong', 188, 'mapped', [commonId]],
    ['should show error message if start date is greater than the end date', 212, 'mapped', [reversedRangeId]]
  ]);
  const componentUnitGroup = ledger.groups.find(item => item.id === 'common-service-message-component-unit-parity');
  const componentUnitPinned = componentUnitGroup?.legacy.find(item => item.path === commonPath && item.sourceSpecSha256 === commonSource.sourceSpecSha256);
  const roleFallbackGroup = ledger.groups.find(item => item.id === 'common-service-message-public-role-fallback');
  const roleFallbackPinned = roleFallbackGroup?.legacy.find(item => item.path === commonPath && item.sourceSpecSha256 === commonSource.sourceSpecSha256);
  assert.deepEqual(componentUnitPinned?.caseMappings.map(item => [item.sourceScenario, item.sourceLine, item.occurrence, item.status]), [
    ['should create', 68, undefined, 'mapped'],
    ['should get the service messages and filter according to roles', 73, 1, 'mapped'],
    ['should get the service messages and filter according to roles', 80, 2, 'mapped'],
    ['should add an item to the hidden message list', 205, undefined, 'mapped']
  ]);
  assert.deepEqual(roleFallbackPinned?.caseMappings.map(item => [item.sourceScenario, item.sourceLine, item.status]), [
    ['should allow message through if userRoles is empty and roles is .+', 249, 'mapped']
  ]);
  const sourceMappings = [
    ...commonPinned.caseMappings,
    ...componentUnitPinned.caseMappings,
    ...roleFallbackPinned.caseMappings
  ];
  assert.equal(sourceMappings.length, 14);
  assert.ok(sourceMappings.every(item => item.status === 'mapped'));
  assert.deepEqual(commonGroup?.core.filter(item => item.lane === 'browser').map(item => item.id), [dateWindowBrowser]);
  assert.deepEqual(required.browser.required.filter(item => item.title === dateWindowBrowser.title), [dateWindowBrowser]);
  const serviceMessages = featureMap.features.find(item => item.feature === 'Service messages');
  assert.deepEqual(serviceMessages?.contracts.browser.filter(item => item.title === dateWindowBrowser.title), [featureBrowserId]);

  const fieldPath = 'projects/ccd-case-ui-toolkit/src/lib/shared/services/form/field-type-sanitiser.spec.ts';
  const fieldGroup = ledger.groups.find(item => item.id === 'toolkit-field-type-sanitiser-scalar-and-nested-parity');
  const fieldSource = ledger.sources.toolkit.testFiles.find(item => item.path === fieldPath);
  const fieldPinned = fieldGroup?.legacy.find(item => item.path === fieldPath);
  const fieldIds = [
    'FieldTypeSanitiser pinned Toolkit parity preserves empty nested DynamicMultiSelectList options from the parent case value',
    'FieldTypeSanitiser pinned Toolkit parity leaves a complex field unchanged when it contains no DynamicMultiSelectList',
    'FieldTypeSanitiser pinned Toolkit parity does not hydrate hidden nested DynamicMultiSelectList options',
    'FieldTypeSanitiser pinned Toolkit parity does not hydrate options for nested MultiSelectList fields',
    'FieldTypeSanitiser pinned Toolkit parity replaces null nested DynamicMultiSelectList options from the parent case value',
    'FieldTypeSanitiser pinned Toolkit parity hydrates a deeply nested DynamicMultiSelectList from its parent case value',
    'FieldTypeSanitiser pinned Toolkit parity hydrates a direct complex-field DynamicMultiSelectList from its parent case value'
  ];
  const fieldScenarios = [
    'should enrich dynamiclist casefields values with correct format ',
    'should populate list_items for DynamicMultiSelectList within complex fields',
    'should update list_items with empty list_items in _value',
    'should handle no DynamicMultiSelectList fields in object',
    'should not ammend list items if display_context is HIDDEN',
    'should only add list_items to type DynamicMultiSelectList',
    'should replace list_items if list_items is null',
    'should add list_items to type DynamicMultiSelectList in deeply nested field',
    'should add list_items to type DynamicRadioButtonList in deeply nested field',
    'should add list_items to type DynamicList in deeply nested field',
    'should add list_items to type FixedList in deeply nested field'
  ];
  assert.deepEqual([fieldSource?.sourceSpecSha256, fieldSource?.caseInventory], [
    'dbee5cc53ac993fba33922fbc1b7acb3e61dce93a7947be6eceac2d0cc629a59', { active: 11, skipped: 0 }
  ]);
  assert.deepEqual(fieldPinned?.scenarios, fieldScenarios);
  assert.deepEqual(fieldPinned?.caseMappings.map(item => item.sourceScenario), fieldScenarios);
  assert.equal(fieldPinned?.caseMappings.filter(item => item.status === 'mapped').length, 11);
  assert.equal(fieldPinned?.caseMappings.filter(item => item.status === 'partial').length, 0);
  assert.equal(fieldPinned?.caseMappings.filter(item => item.status === 'unmapped').length, 0);
  assert.deepEqual(fieldPinned?.caseMappings.slice(2, 7).map(item => [item.status, item.coreIds]), [
    ['mapped', [fieldIds[0]]],
    ['mapped', [fieldIds[1]]],
    ['mapped', [fieldIds[2]]],
    ['mapped', [fieldIds[3]]],
    ['mapped', [fieldIds[4]]]
  ]);
  assert.match(fieldPinned?.caseMappings[3]?.note ?? '', /Toolkit source does not assert sibling preservation/);
  assert.deepEqual(fieldPinned?.caseMappings[7], {
    sourceScenario: fieldScenarios[7],
    coreIds: [fieldIds[5]],
    status: 'mapped',
    note: 'Core directly asserts that the source-shaped deeply nested DynamicMultiSelectList receives the populated list_items array from its parent case value.'
  });
  assert.deepEqual(fieldPinned?.caseMappings[1], {
    sourceScenario: fieldScenarios[1],
    coreIds: [fieldIds[6]],
    status: 'mapped',
    note: 'Core calls the public FieldTypeSanitiser helper with the source-shaped sendMessageObject complex field and directly asserts that the child receives the parent value\'s list_items.'
  });
  assert.ok([...fieldIds, commonId].every(id => required.editorUnit.required.includes(id)));
  const toolkitFeature = featureMap.features.find(item => item.feature === 'Toolkit FieldTypeSanitiser scalar and nested parity');
  const commonFeature = featureMap.features.find(item => item.feature === 'Service messages');
  assert.ok(fieldIds.every(id => toolkitFeature?.contracts.editorUnit.includes(id)));
  assert.ok(commonFeature?.contracts.editorUnit.includes(commonId));
  assert.equal(fieldGroup?.disposition, 'reuse');
  assert.deepEqual(fieldGroup?.gaps, []);
});

test('Toolkit organisation readers map exact selected identity and formatted address while leaving construction smokes unmapped', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const group = ledger.groups.find(item => item.id === 'toolkit-organisation-readers-parity');
  const revision = 'b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc';
  const feature = mapping.features.find(item => item.feature === 'Case editor: fields and forms');
  const cases = [
    ['raw', '831c7dfcbe77e32a0ee94b830ac6f3d722beb33e72456b93e2d31eb49385ae1b'],
    ['table', '981b640add1de8001757f00ffa2748ab3740ab2d03c91115b5c0a99adcf36c2a']
  ];

  for (const [variant, hash] of cases) {
    const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/organisation/read-organisation-field-' + variant + '.component.spec.ts';
    const id = 'Migrated Toolkit component parity renders the selected organisation through the ' + variant + ' reader';
    const source = ledger.sources.toolkit.testFiles.find(item => item.path === path);
    const legacy = group?.legacy.find(item => item.path === path);
    assert.deepEqual([source?.disposition, source?.sourceSpecSha256, source?.caseInventory], ['partial', hash, { active: 2, skipped: 0 }]);
    assert.deepEqual([legacy?.sourceSpecSha256, legacy?.caseInventory], [hash, source.caseInventory]);
    assert.ok(legacy?.runner.endsWith(revision));
    assert.deepEqual(legacy?.caseMappings, source.caseMappings);
    assert.deepEqual(legacy?.caseMappings.map(item => [item.sourceLine, item.sourceScenario, item.status, item.coreIds]), [
      [143, 'should create', 'unmapped', []],
      [147, 'should read selected organisation', 'mapped', [id]]
    ]);
    assert.match(legacy?.caseMappings[1]?.note ?? '', /organisation ID, selected name and complete seven-segment address/);
    assert.ok(group?.core.some(entry => entry.lane === 'editorUnit' && entry.id === id));
    assert.ok(inventory.editorUnit.required.includes(id));
    assert.ok(feature?.contracts.editorUnit.includes(id));
  }

  assert.ok(group?.evidence.includes('tests/editor/legacy-subject-parity-coverage.spec.ts'));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('Toolkit LoadingService maps observable token transitions and shared-spinner cleanup', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/services/loading/loading.service.spec.ts';
  const hash = '640a4ea3314f944d484bf759c48bf0a41b2bafcbfb6abc5b3432a816b8957b8a';
  const source = ledger.sources.toolkit.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'toolkit-loading-service-shared-spinner-cleanup');
  const legacy = group?.legacy.find(item => item.path === path);
  const classic = 'Search result data transport keeps classic search GET filters and releases its loading token on response';
  const elastic = 'Search result data transport keeps elastic search POST paging, sort and filters and releases only its local token on error';
  const spinner = 'Toolkit LoadingService parity clears the shared spinner after no-argument unregister';
  const scenarios = [
    [20, 'should return observable of true when a token is registered', classic],
    [27, 'should return observable of false when all tokens are unregistered', elastic],
    [39, 'should return observable of true when multiple tokens are registered, yet one is unregistered', elastic],
    [60, 'should delete stored spinner token and return observable of false', spinner]
  ];
  assert.deepEqual([source?.disposition, source?.sourceSpecSha256, source?.caseInventory], ['mapped', hash, { active: 4, skipped: 0 }]);
  assert.deepEqual([legacy?.sourceSpecSha256, legacy?.caseInventory], [hash, source.caseInventory]);
  assert.ok(legacy?.runner.endsWith('b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc'));
  assert.deepEqual(legacy?.scenarios, scenarios.map(([, title]) => title));
  assert.deepEqual(legacy?.caseMappings.map(item => [item.sourceLine, item.sourceScenario, item.status, item.coreIds]),
    scenarios.map(([line, title, id]) => [line, title, 'mapped', [id]]));
  const ids = [classic, elastic, spinner];
  assert.deepEqual(group?.core, ids.map(id => ({ lane: 'editorUnit', id })));
  assert.ok(ids.every(id => inventory.editorUnit.required.includes(id)));
  const transportFeature = mapping.features.find(item => item.feature === 'Toolkit search results and field rendering');
  assert.ok([classic, elastic].every(id => transportFeature?.contracts.editorUnit.includes(id)));
  const spinnerFeature = mapping.features.find(item => item.feature === 'Toolkit LoadingService shared-spinner parity');
  assert.deepEqual(spinnerFeature?.contracts.editorUnit, [spinner]);
  assert.ok(group?.evidence.includes('tests/editor/search-result-data.spec.ts'));
  assert.match(legacy?.caseMappings[2]?.note ?? '', /five timed tokens.*two overlapping tokens/);
  assert.match(legacy?.caseMappings[3]?.note ?? '', /checks only hasSharedSpinner/);
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('Toolkit LabelField maps pinned scenarios and keeps cached initialization separately covered', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const requiredSpecs = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/label/label-field.component.spec.ts';
  const revision = 'b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc';
  const digest = '0ce10a9c39279b19862ef2b1e660b21f3b815793eea80f8e33a86e7a2c869f95';
  const current = ledger.sources.toolkit.sourceOverlays.find(item => item.revision === revision)
    ?.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'toolkit-label-field-rendering-parity');
  const legacy = group?.legacy[0];
  const prefix = 'Markdown links in substituted case labels ';
  const additiveIds = [
    prefix + 'keeps a cached read-only label on initialization with an omitted form group',
    prefix + 'keeps a cached read-only label on initialization with an empty form group',
    prefix + 'keeps a cached read-only label on initialization with a form group with only unrelated controls',
  ];
  const formId = prefix + 'keeps disabled form-only label text literal through repeated language switches';
  const documentLinkId = 'Rendered Markdown caller and lifecycle contracts keeps the validated existing-application document link through locale changes';
  const contextId = prefix + 'keeps template links but renders interpolated Markdown as literal text';
  const plainId = 'CaseHeader standalone rendering parity renders the configured title through the real Markdown child';

  assert.deepEqual([current?.disposition, current?.caseInventory, current?.sourceSpecSha256],
    ['mapped', { active: 3, skipped: 0 }, digest]);
  assert.deepEqual([legacy?.path, legacy?.caseInventory, legacy?.sourceSpecSha256], [path, current?.caseInventory, digest]);
  assert.ok(legacy?.runner.endsWith(revision));
  assert.deepEqual(legacy?.caseMappings.map(item => [item.sourceLine, item.sourceScenario, item.status, item.coreIds]), [
    [82, 'keeps event document links when switching languages with a helper value only in the form', 'mapped', [documentLinkId]],
    [124, 'Should render a table with the field label in the markdown tag in the header', 'mapped', [plainId]],
    [140, 'Should render label after substitution of fields in label', 'mapped', [contextId]],
  ]);
  assert.deepEqual(group?.core.map(item => item.id), [plainId, contextId, formId, documentLinkId]);
  assert.ok(group?.gaps.some(item => /Consumer integration, PCS deployment behavior/.test(item)));
  const feature = mapping.features.find(item => item.feature === 'Markdown instance rendering and service-owned policy');
  assert.ok([...additiveIds, formId, documentLinkId].every(id =>
    requiredSpecs.includes(id) && inventory.editorUnit.required.includes(id) && feature?.contracts.editorUnit.includes(id)));
  const caseHeader = mapping.features.find(item => item.feature === 'Toolkit CaseHeader standalone rendering');
  assert.ok(requiredSpecs.includes(plainId) && inventory.editorUnit.required.includes(plainId)
    && caseHeader?.contracts.editorUnit.includes(plainId));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('Toolkit session guard maps stored-profile cleanup to the required Core guard contract', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const revision = 'b9ef152b2ea618b1ece97030fb6a00793c3bb931';
  const sourcePath = 'projects/ccd-case-ui-toolkit/src/lib/shared/services/session/session-storage.guard.spec.ts';
  const sourceHash = '6ce0a3e8b3163f30bb2eb703425459082d41dec9faae15ef6d345b4f0c3af525';
  const group = ledger.groups.find(item => item.id === 'toolkit-session-storage-guard-activation');
  const [historical, current] = group?.legacy ?? [];
  const overlay = ledger.sources.toolkit.sourceOverlays
    .find(item => item.revision === revision)?.testFiles.find(item => item.path === sourcePath);
  const privacy = current?.caseMappings.find(item => item.sourceScenario === 'removes sensitive fields left in session storage by an older app version');
  const feature = mapping.features.find(item => item.feature === 'Session guard and storage diagnostics');

  assert.deepEqual([historical?.caseInventory, historical?.scenarios.length], [{ active: 4, skipped: 0 }, 4]);
  assert.deepEqual([current?.path, current?.sourceSpecSha256, current?.caseInventory], [sourcePath, sourceHash, { active: 5, skipped: 0 }]);
  assert.deepEqual([overlay?.sourceSpecSha256, overlay?.caseInventory, overlay?.disposition], [sourceHash, { active: 5, skipped: 0 }, 'mapped']);
  assert.deepEqual(current?.caseMappings.map(item => item.sourceScenario), current?.scenarios);
  assert.equal(current?.caseMappings.length, 5);
  assert.deepEqual([privacy?.sourceLine, privacy?.status, privacy?.coreIds], [30, 'mapped', [
    'SessionStorageGuard removes legacy credentials before allowing navigation without losing roles or assignments'
  ]]);
  const mappedCases = current?.caseMappings.filter(item => item.status === 'mapped') ?? [];
  assert.equal(mappedCases.length, 5);
  for (const { coreIds } of mappedCases) {
    assert.ok(coreIds.length > 0);
    for (const id of coreIds) {
      assert.ok(inventory.editorUnit.required.includes(id));
      assert.ok(feature?.contracts.editorUnit.includes(id));
      assert.ok(group?.core.some(item => item.lane === 'editorUnit' && item.id === id));
    }
  }
  assert.ok(group?.gaps.some(gap => /consumer.*acceptance/.test(gap)));
  assert.ok(group?.gaps.some(gap => /sanitized structured logging/.test(gap)));
  assert.ok(!group?.gaps.some(gap => /rejects arrays and primitive JSON/.test(gap)));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('Judicial and invitation map pinned scenarios without crediting unsupported outcomes', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const invitationId = 'Invitation forwards permission errors and preselects each role independently';
  const recoveryId = 'Judicial writer real control lifecycle reports a search failure without terminating the later successful autocomplete search';
  const cases = [
    {
      family: 'toolkit', groupId: 'toolkit-judicial-saved-identity',
      revision: 'b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc',
      path: 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/judicial-user/write-judicial-user-field.component.spec.ts',
      digest: '4ec4631a946bb89224e8ef4c5124ba029c3200824f2160868e2690fad4ffd3aa',
      active: 23, overlayDisposition: 'partial',
      mapped: [236, 249, 263, 292, 308, 334, 341, 349, 362, 377, 408, 413, 418, 427, 457, 474, 511, 533],
      partial: [218, 276, 357, 393, 487],
      unmapped: [],
      confirmedLines: [263, 292, 308], contractId: recoveryId
    },
    {
      family: 'common', groupId: 'common-invite-user-permission-surface',
      revision: '6451c0abbc0bfc692dc95cd07c1e4b95877c3033',
      path: 'projects/exui-common-lib/src/lib/components/invite-user-permissions/invite-user-permission.component.spec.ts',
      digest: '7e5326cc2b31cc664673d62be7489ad1137f60197954bfbfbb23930f1415ba87',
      active: 4, overlayDisposition: 'mapped',
      mapped: [63, 67, 79, 96], partial: [], unmapped: [],
      confirmedLines: [63, 67, 79, 96], contractId: invitationId
    }
  ];

  for (const entry of cases) {
    const source = ledger.sources[entry.family];
    const overlay = source.sourceOverlays.find(item => item.revision === entry.revision)
      ?.testFiles.find(item => item.path === entry.path);
    const group = ledger.groups.find(item => item.id === entry.groupId);
    const legacy = group?.legacy.find(item => item.path === entry.path);
    const count = { active: entry.active, skipped: 0 };
    assert.deepEqual([overlay?.sourceSpecSha256, overlay?.caseInventory, overlay?.disposition], [entry.digest, count, entry.overlayDisposition]);
    assert.deepEqual([legacy?.sourceSpecSha256, legacy?.caseInventory, legacy?.caseMappings?.length], [entry.digest, count, entry.active]);
    assert.equal(group.consumerAcceptance, 'pending');
    assert.equal(group.owner.acceptance, 'pending');
    assert.deepEqual(legacy.scenarios, legacy.caseMappings.map(item => item.sourceScenario));
    for (const status of ['mapped', 'partial', 'unmapped']) {
      assert.deepEqual(legacy.caseMappings.filter(item => item.status === status).map(item => item.sourceLine), entry[status]);
    }
    for (const line of entry.confirmedLines) {
      assert.deepEqual(legacy.caseMappings.find(item => item.sourceLine === line)?.coreIds, [entry.contractId]);
    }
    if (entry.family === 'toolkit') {
      const nullFormatterId = 'Judicial writer real control lifecycle returns undefined when direct display formatting receives a null judicial user';
      const nullFormatter = legacy.caseMappings.find(item => item.sourceLine === 413);
      assert.deepEqual([nullFormatter?.status, nullFormatter?.coreIds], ['mapped', [nullFormatterId]]);
      assert.ok(inventory.editorUnit.required.includes(nullFormatterId));
      const requiredErrorId = 'Judicial writer real control lifecycle registers mandatory auxiliary validation without changing case keys or a safe sibling';
      const requiredError = legacy.caseMappings.find(item => item.sourceLine === 533);
      assert.deepEqual([requiredError?.status, requiredError?.coreIds], ['mapped', [requiredErrorId]]);
      assert.ok(inventory.editorUnit.required.includes(requiredErrorId));
      const openPanelId = 'Judicial writer real control lifecycle defers clearing unmatched JudicialUser text while the autocomplete panel is open';
      const openPanel = legacy.caseMappings.find(item => item.sourceLine === 474);
      assert.deepEqual([openPanel?.status, openPanel?.coreIds], ['mapped', [openPanelId]]);
      assert.ok(inventory.editorUnit.required.includes(openPanelId));
    }
    const coreIds = legacy.caseMappings.flatMap(item => item.coreIds);
    assert.ok(coreIds.every(id => inventory.editorUnit.required.includes(id)
      && group.core.some(item => item.lane === 'editorUnit' && item.id === id)));
  }

  const invitation = mapping.features.find(item => item.feature === 'User invitation');
  assert.equal(invitation?.contracts.editorUnit.filter(id => id === invitationId).length, 1);
  const invitationGroup = ledger.groups.find(item => item.id === 'common-invite-user-permission-surface');
  const invitationSource = invitationGroup?.legacy.find(item => item.path === cases[1].path);
  assert.equal(invitationSource?.runner, 'Angular CLI Karma/Jasmine library unit suite at pinned CommonLib commit 6451c0abbc0bfc692dc95cd07c1e4b95877c3033');
  assert.deepEqual(invitationGroup?.gaps, ['Production AO and MO invitation wiring and adoption remain pending.']);
});

test('Toolkit Markdown mappings distinguish public contracts from retired global-parser test state', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/markdown/markdown.component.spec.ts';
  const digest = '806a0bb93d0df34027147ee84bab0c7d5794c956cd00307bdc38f35d26f75b3b';
  const source = ledger.sources.toolkit.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'toolkit-markdown-same-origin-link-parity');
  const legacy = group?.legacy.find(item => item.path === path);
  const allowed = 'Markdown same-origin absolute link parity keeps an absolute same-origin URL as a link when its Markdown label matches the href';
  const blocked = 'Markdown blocked-origin absolute link parity renders a blocked-origin absolute URL as text when its Markdown label matches the href';
  const named = 'Markdown named external link parity renders an anchor when Markdown link syntax is detected';
  assert.deepEqual([source?.sourceSpecSha256, source?.caseInventory, source?.disposition], [digest, { active: 4, skipped: 0 }, 'mapped']);
  assert.deepEqual([legacy?.sourceSpecSha256, legacy?.caseInventory], [digest, { active: 4, skipped: 0 }]);
  assert.deepEqual(legacy?.caseMappings.map(item => item.status), ['mapped', 'mapped', 'mapped', 'retired']);
  assert.deepEqual(legacy?.caseMappings.map(item => item.coreIds), [[allowed], [blocked], [named], []]);
  assert.match(legacy?.caseMappings[3].note ?? '', /global marked renderer.*separate Markdown link string.*instance-owned parser/);
  assert.deepEqual(group?.core.map(item => item.id), [allowed, blocked, named]);
  const feature = mapping.features.find(item => item.feature === 'Markdown instance rendering and service-owned policy');
  assert.ok([allowed, blocked, named].every(id => inventory.editorUnit.required.includes(id) && feature?.contracts.editorUnit.includes(id)));
  assert.equal(group?.owner.acceptance, 'pending');
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('Angular 22 date-time picker required contracts are mapped to their isolated package entry', () => {
  const feature = mapping.features.find(item => item.feature === 'Angular 22 Core date-time picker entry');
  const required = inventory.editorUnit.required.filter(id => id.startsWith('Angular 22 Core DateTimePicker rendered contracts '));
  assert.equal(required.length, 30);
  assert.deepEqual(feature?.contracts.editorUnit, required);
});

test('Toolkit query-read maps current source assertions to the required Core wrapper contracts', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const requiredSpecs = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const path = 'projects/ccd-case-ui-toolkit/src/lib/shared/components/palette/query-management/read-query-management-field.component.spec.ts';
  const revision = 'b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc';
  const hash = 'cec541b061d63747c3f02aee7e1f6ac3584f47c03d72606748006c3a07acb46a';
  const source = ledger.sources.toolkit.sourceOverlays.find(item => item.revision === revision)
    ?.testFiles.find(item => item.path === path);
  const group = ledger.groups.find(item => item.id === 'toolkit-current-query-external-followup-button');
  const legacy = group?.legacy.find(item => item.path === path);
  const coreId = 'Query Management external follow-up route transition opens the follow-up route with the case, sequence and selected query identifiers';
  const feature = mapping.features.find(item => item.feature === 'Case query detail display and response policy');

  assert.deepEqual([source?.sourceSpecSha256, source?.caseInventory, source?.disposition], [hash, { active: 19, skipped: 0 }, 'partial']);
  assert.equal(legacy?.sourceSpecSha256, hash);
  assert.deepEqual(legacy?.caseInventory, source.caseInventory);
  assert.deepEqual(legacy?.caseMappings.map(item => item.sourceLine),
    [215, 219, 225, 238, 247, 257, 280, 288, 297, 305, 314, 326, 335, 343, 349, 361, 368, 383, 398]);
  assert.deepEqual(legacy?.caseMappings.map(item => item.sourceScenario), legacy?.scenarios);
  assert.deepEqual(legacy.caseMappings.filter(item => item.status !== 'mapped').map(item => [item.sourceLine, item.status]),
    [[247, 'partial']]);
  assert.match(legacy.caseMappings.find(item => item.sourceLine === 247)?.note ?? '', /mutable role fixture/);
  for (const line of [247, 257]) {
    assert.ok(legacy.caseMappings.find(item => item.sourceLine === line)?.core.some(item => item.lane === 'editorUnit' && item.id === coreId));
  }
  for (const row of legacy.caseMappings) {
    assert.ok(row.core.length > 0, row.sourceScenario);
    for (const contract of row.core) {
      assert.deepEqual(group.core.find(item => item.lane === contract.lane && (item.id === contract.id
        || typeof item.id === 'object' && item.id.title === contract.id.title)), contract);
      if (contract.lane === 'editorUnit') {
        assert.ok(inventory.editorUnit.required.includes(contract.id) && requiredSpecs.includes(contract.id));
      } else {
        assert.deepEqual(inventory.browser.required.find(item => item.title === contract.id.title), contract.id);
      }
    }
  }
  assert.ok(feature?.contracts.editorUnit.includes(coreId));
  assert.match(group?.rationale ?? '', /public-wrapper router harness/);
  assert.equal(group?.consumerAcceptance, 'pending');
});

test('AddressesService maps the malformed Toolkit response and registers valid empty results separately', () => {
  const ledger = JSON.parse(readFileSync(new URL('./legacy-test-dispositions.json', import.meta.url), 'utf8'));
  const contracts = JSON.parse(readFileSync(new URL('./contracts.json', import.meta.url), 'utf8'));
  const required = JSON.parse(readFileSync(new URL('./editor/required-specs.json', import.meta.url), 'utf8'));
  const featureMap = JSON.parse(readFileSync(new URL('./feature-evidence-map.json', import.meta.url), 'utf8'));
  const id = 'Address lookup migration contract Address lookup additive contract returns an empty list for a valid zero-result response';
  const malformedId = 'Address lookup migration contract reports a subscriber error for a malformed array lookup response';
  const countId = 'Address lookup migration contract preserves every postcode result in service order while normalizing each record';
  const group = ledger.groups.find(item => item.id === 'toolkit-addresses-service-parity');
  const source = group?.legacy.find(item => item.path.endsWith('/services/addresses/addresses.service.spec.ts'));
  const sourceCase = source?.caseMappings.find(item => item.sourceScenario === 'should return subscriber error when postcode service returns zero');
  const countCase = source?.caseMappings.find(item => item.sourceScenario === 'should return all addresses from a given postcode location');
  const additive = featureMap.features.filter(item => item.feature === 'Address lookup empty result behavior (additive Core contract)');

  assert.ok(contracts.editorUnit.required.includes(id));
  assert.ok(required.includes(id));
  assert.deepEqual(additive, [{ feature: 'Address lookup empty result behavior (additive Core contract)', contracts: { editorUnit: [id] } }]);
  assert.ok(group?.core.some(item => item.lane === 'editorUnit' && item.id === id));
  assert.equal(source?.runner, 'Karma/Jasmine at Toolkit master b7d0904dcfc9761abc7efef4af8ad98dc8cabfbc');
  assert.equal(source?.sourceSpecSha256, 'fb7390b9b7db4f7b0bd482be791b52a7c78ab58958f00b423c7f9bc57823417d');
  assert.deepEqual([sourceCase?.sourceLine, sourceCase?.status, sourceCase?.coreIds], [76, 'mapped', [malformedId]]);
  assert.match(sourceCase?.note ?? '', /bare array/);
  assert.ok(contracts.editorUnit.required.includes(malformedId) && required.includes(malformedId));
  assert.ok(group?.core.some(item => item.lane === 'editorUnit' && item.id === malformedId));
  assert.ok(featureMap.features.some(item => item.contracts.editorUnit?.includes(malformedId)));
  assert.deepEqual([countCase?.sourceLine, countCase?.status, countCase?.coreIds], [43, 'mapped', [countId]]);
  assert.ok(contracts.editorUnit.required.includes(countId) && required.includes(countId));
  assert.ok(group?.core.some(item => item.lane === 'editorUnit' && item.id === countId));
  assert.ok(featureMap.features.some(item => item.contracts.editorUnit?.includes(countId)));
});
