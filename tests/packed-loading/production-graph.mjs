import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { SourceMap } from 'node:module';
import { basename, join } from 'node:path';
import ts from 'typescript';

const owners = {
  validation: '/hmcts-rpx-xui-core-lib-forms-validation.mjs',
  date: '/hmcts-rpx-xui-core-lib-case-editor-date.mjs',
  session: '/hmcts-rpx-xui-core-lib-case-session-error.mjs',
};

function* generatedTokens(source) {
  /** @type {ts.Node[]} */
  const pending = [source];
  while (pending.length > 0) {
    const node = pending.pop();
    if (node.kind === ts.SyntaxKind.EndOfFileToken || node.kind >= ts.SyntaxKind.FirstJSDocNode && node.kind <= ts.SyntaxKind.LastJSDocNode) continue;
    const children = node.getChildren(source);
    if (children.length > 0) {
      pending.push(...children);
      continue;
    }
    if (node.kind >= ts.SyntaxKind.FirstToken && node.kind <= ts.SyntaxKind.LastToken) yield node;
  }
}

// Count only mappings at actual generated non-trivia tokens, never source-list metadata.
function retainedSources(file, code, payload) {
  assert.equal(payload.version, 3, 'Expected a version3 generated source map');
  assert.ok(Array.isArray(payload.sources) && payload.sources.every(source => typeof source === 'string'), 'Missing generated source-map sources');
  assert.equal(typeof payload.mappings, 'string', 'Missing generated source-map mappings');
  const map = new SourceMap(payload);
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.ES2022, true, ts.ScriptKind.JS);
  const retained = {};
  let unmappedTokens = 0;
  for (const node of generatedTokens(source)) {
    const position = source.getLineAndCharacterOfPosition(node.getStart(source));
    const entry = map.findEntry(position.line, position.character);
    if ('generatedLine' in entry && entry.generatedLine === position.line && 'originalSource' in entry && typeof entry.originalSource === 'string') retained[entry.originalSource] = (retained[entry.originalSource] ?? 0) + 1;
    else unmappedTokens++;
  }
  return { retained, unmappedTokens };
}

export function applicationInitial(stats, code, entryPointSuffix = '/production-main.ts') {
  assert.ok(stats.outputs && typeof stats.outputs === 'object', 'Missing application output stats');
  const entries = Object.entries(stats.outputs).filter(([, output]) => output.entryPoint?.endsWith(entryPointSuffix));
  assert.equal(entries.length, 1, 'Expected one production application entry');
  const initial = new Set();
  const visit = file => {
    if (initial.has(file)) return;
    assert.ok(code.has(file), `Missing emitted initial chunk: ${file}`);
    initial.add(file);
    const source = ts.createSourceFile(file, code.get(file), ts.ScriptTarget.ES2022, true, ts.ScriptKind.JS);
    for (const node of source.statements) {
      if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text.startsWith('./')) visit(basename(node.moduleSpecifier.text));
    }
  };
  visit(basename(entries[0][0]));
  return initial;
}

export function applicationModules(stats) {
  const modules = new Map();
  for (const [file, output] of Object.entries(stats.outputs ?? {})) {
    if (!file.endsWith('.js')) continue;
    assert.ok(output.inputs && typeof output.inputs === 'object', 'Missing application retained-input stats');
    modules.set(basename(file), new Set(Object.entries(output.inputs).filter(([, input]) => input.bytesInOutput > 0).map(([source]) => source)));
  }
  return modules;
}

/** @param {string} directory @param {{builder: 'application', statsPath?: string}} options */
export function inspectProductionLoadingGraph(directory, options) {
  assert.equal(options.builder, 'application', 'Only application production qualification is admitted');
  const files = readdirSync(directory).filter(file => file.endsWith('.js'));
  assert.ok(files.length > 0, 'No emitted production JavaScript');
  const code = new Map(files.map(file => [file, readFileSync(join(directory, file), 'utf8')]));
  const mappings = Object.fromEntries(files.map(file => [file, retainedSources(file, code.get(file), JSON.parse(readFileSync(join(directory, file + '.map'), 'utf8')))]));
  const forbidden = /hmcts-rpx-xui-core-lib-(?:case-editor-source|node)|@hmcts\/(?:media-viewer|ccpay-web-component)|^node:/;
  for (const mapping of Object.values(mappings)) {
    assert.ok(Object.keys(mapping.retained).every(source => !forbidden.test(source)), 'Forbidden retained production owner');
  }
  const stats = JSON.parse(readFileSync(options.statsPath ?? join(directory, 'stats.json'), 'utf8'));
  const initial = applicationInitial(stats, code);
  const builderModules = applicationModules(stats);
  for (const file of files) {
    assert.ok(builderModules.has(file), `Missing builder module evidence for emitted chunk: ${file}`);
    assert.ok([...builderModules.get(file)].every(source => !forbidden.test(source)), 'Forbidden retained production owner in builder stats');
  }
  const chunks = {};
  for (const [owner, suffix] of Object.entries(owners)) {
    chunks[owner] = files.filter(file => Object.keys(mappings[file].retained).some(source => source.endsWith(suffix)));
    assert.ok(chunks[owner].length > 0, `${owner} has no retained generated token witness`);
    for (const file of chunks[owner]) assert.ok([...builderModules.get(file)].some(source => source.endsWith(suffix)), `${owner} lacks matching builder retained-module evidence`);
  }
  assert.ok(chunks.validation.some(file => initial.has(file)), 'Validation entry must have retained generated code initially');
  assert.ok(chunks.date.every(file => !initial.has(file)), 'Date entry must not be in the initial static graph');
  assert.ok(chunks.session.every(file => !initial.has(file)), 'Session entry must not be in the initial static graph');
  assert.equal(chunks.date.length, 1, 'Expected one actual date owner chunk');
  assert.equal(chunks.session.length, 1, 'Expected one actual session owner chunk');
  assert.notEqual(chunks.date[0], chunks.session[0], 'Date and session must occupy distinct chunks');
  const orderedInitial = [...initial];
  orderedInitial.sort((left, right) => {
    if (left < right) return -1;
    if (left > right) return 1;
    return 0;
  });
  return { builder: options.builder, initial: orderedInitial, date: chunks.date[0], session: chunks.session[0], mappings,
    builderModuleEvidenceScope: 'Positive emitted bytesInOutput',
    attributionScope: 'Generated non-trivia token-start mappings to public FESM owners, not exact retained-byte or semantic coverage. Unmapped generated tokens remain explicitly counted.' };
}
