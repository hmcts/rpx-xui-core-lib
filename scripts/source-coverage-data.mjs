import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import istanbul from 'istanbul-lib-coverage';
import ts from 'typescript';

const { createCoverageMap } = istanbul;

const metrics = ['lines', 'statements', 'functions', 'branches'];
function compare(left, right) {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value));
const within = (root, path) => path === root || path.startsWith(root + sep);
const eligible = path => path.endsWith('.ts') && !/\.(?:spec|test|d)\.ts$/.test(path);
const vendor = path => path.split(sep).includes('node_modules');
// Shared inventory policy; filesystem ownership and symlink safety are checked by the summarizer.
export function isOwnedSourceCandidate(root, file) {
  const core = resolve(root, 'projects/core-lib'), path = resolve(root, file);
  if (!within(core, path) || !eligible(path) || vendor(path)) return false;
  const local = relative(core, path).split(sep);
  return !path.endsWith('.mock.ts') && !path.endsWith('.fixture.ts') &&
    !local.some(part => ['test', 'testing', 'test-data', '__tests__', '__mocks__', 'fixtures'].includes(part));
}
export function isSourceInCoverageLayer(root, file, layer = 'all') {
  assert.ok(['all', 'combined', 'editor', 'i18n', 'node'].includes(layer), 'Unknown coverage source ownership layer');
  if (!isOwnedSourceCandidate(root, file)) return false;
  const first = relative(resolve(root, 'projects/core-lib'), resolve(root, file)).split(sep)[0];
  const owner = first === 'case' ? 'editor' : first === 'i18n' ? 'i18n' : first === 'node' ? 'node' : null;
  return layer === 'all' || (layer === 'combined' ? owner !== null : owner === layer);
}
function nonmetricReason(source, file) {
  const output = ts.transpileModule(source, { fileName: file, reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, experimentalDecorators: true } });
  assert.ok(!output.diagnostics?.some(item => item.category === ts.DiagnosticCategory.Error), 'Cannot classify invalid TypeScript coverage source');
  const emitted = ts.createSourceFile(`${file}.js`, output.outputText, ts.ScriptTarget.ES2022, true, ts.ScriptKind.JS);
  const passive = emitted.statements.every(statement => ts.isEmptyStatement(statement) || ts.isExportDeclaration(statement));
  if (passive) return 'Erased declarations or pure re-export source; no own native executable counters';
  // V8 emits no native locations for classes made entirely of uninitialised
  // data fields. Keep them in the owned inventory without inventing coverage.
  const original = ts.createSourceFile(file, source, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS);
  const simpleModel = emitted.statements.every(statement => ts.isClassDeclaration(statement) || ts.isExportDeclaration(statement) || ts.isEmptyStatement(statement)) &&
    original.statements.some(ts.isClassDeclaration) && original.statements.every(statement => {
    if (ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement) || ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement)) return true;
    return ts.isClassDeclaration(statement) && statement.members.length > 0 && !ts.getDecorators(statement)?.length &&
      !statement.heritageClauses?.some(clause => clause.token !== ts.SyntaxKind.ImplementsKeyword) && statement.members.every(member =>
      ts.isPropertyDeclaration(member) && ts.isIdentifier(member.name) && !member.initializer && !ts.getDecorators(member)?.length &&
      !member.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.StaticKeyword));
  });
  return simpleModel ? 'Data-only class with uninitialised fields; no own native V8 counters' : null;
}

function canonical(root, path) {
  assert.ok(typeof path === 'string' && path.trim() && !path.includes('\0'), 'Invalid coverage path');
  const absolute = resolve(root, path);
  try { return realpathSync(absolute); } catch (error) {
    if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
    return absolute;
  }
}
function location(value) {
  const position = (p, end) => object(p) && Number.isSafeInteger(p.line) && p.line > 0 &&
    ((Number.isSafeInteger(p.column) && p.column >= 0) || (end && (p.column === null || p.column === Infinity)));
  assert.ok(object(value) && position(value.start, false) && position(value.end, true), 'Invalid coverage location');
}
function validateFile(file) {
  assert.ok(object(file), 'Invalid file coverage object');
  const warnings = [];
  const inspect = (range, id, kind) => {
    location(range);
    if (range.end.line < range.start.line || (range.end.line === range.start.line &&
      range.end.column !== null && range.end.column < range.start.column)) {
      warnings.push({ id, kind, originalRange: structuredClone(range) });
    }
  };
  for (const [mapName, counterName] of [['statementMap', 's'], ['fnMap', 'f'], ['branchMap', 'b']]) {
    validateCounters(file[mapName], file[counterName], mapName, counterName, inspect);
  }
  return warnings;
}
function implicitAlternative(alternative) {
  return object(alternative) && object(alternative.start) && object(alternative.end) &&
    Object.keys(alternative.start).length === 0 && Object.keys(alternative.end).length === 0;
}
function validateEntry(entry, hits, id, counterName, inspect) {
  if (counterName === 's') {
    inspect(entry, id, 'statement');
    return;
  }
  if (counterName === 'f') {
    assert.ok(object(entry) && typeof entry.name === 'string', 'Invalid function coverage');
    inspect(entry.decl, id, 'function declaration'); inspect(entry.loc, id, 'function body');
    return;
  }
  assert.ok(object(entry) && typeof entry.type === 'string' && Array.isArray(entry.locations) &&
    entry.locations.length === hits.length, 'Invalid branch coverage slots');
  inspect(entry.loc, id, 'branch');
  for (const [index, alternative] of Array.from(entry.locations).entries()) {
    // Istanbul leaves the implicit else source position unknown; its counter still counts.
    if (!implicitAlternative(alternative)) inspect(alternative, id, `branch alternative ${index}`);
  }
}
function validateCounters(map, counters, mapName, counterName, inspect) {
  assert.ok(object(map) && object(counters), `Missing coverage ${mapName}/${counterName}`);
  const ids = Object.keys(map);
  assert.ok(ids.length === Object.keys(counters).length && ids.every(id => /^\d+$/.test(id) && Object.hasOwn(counters, id)),
    `Coverage map/counter IDs differ: ${counterName}`);
  for (const id of ids) {
    const hits = counterName === 'b' ? counters[id] : [counters[id]];
    assert.ok(Array.isArray(hits) && Array.from(hits).every(hit => Number.isSafeInteger(hit) && hit >= 0), 'Invalid coverage counter');
    validateEntry(map[id], hits, id, counterName, inspect);
  }
}
function exclusionReason(root, key, path, layer) {
  if (vendor(resolve(root, key)) || vendor(path)) return 'dependency';
  if (!path.endsWith('.ts')) return 'not TypeScript source';
  if (!eligible(path)) return 'specification or declaration';
  assert.ok(within(root, path), 'Mapped TypeScript source outside root');
  if (!within(resolve(root, 'projects/core-lib'), path)) return 'outside Core';
  if (!isOwnedSourceCandidate(root, path)) return 'internal test fixture';
  if (!isSourceInCoverageLayer(root, path, layer)) return `outside ${layer} capability ownership`;
}
const hasHits = file => [...Object.values(file.s), ...Object.values(file.f), ...Object.values(file.b).flat()].some(hit => hit > 0);
const summary = value => Object.fromEntries(metrics.map(name => [name,
  { ...value[name], pct: value[name].total === 0 ? null : value[name].pct }]));

// Validates format and ownership. Run/artifact authenticity belongs to the caller's provenance gate.
export function summarizeSourceCoverage({ root, rawCoverage, ownedFiles, expectedSources = [], layer }) {
  assert.ok(['all', 'combined', 'editor', 'i18n', 'node'].includes(layer), 'Explicit source coverage ownership layer is required');
  root = realpathSync(root);
  assert.ok(statSync(root).isDirectory(), 'Coverage root must be a directory');
  assert.ok(object(rawCoverage), 'Coverage must be an object');
  assert.ok(Object.keys(rawCoverage).length > 0, 'Empty coverage map');
  assert.ok(Array.isArray(ownedFiles) && ownedFiles.length > 0, 'Owned source list is empty');
  assert.ok(Array.isArray(expectedSources), 'Expected source witnesses must be an array');
  const sources = new Map();
  for (const file of ownedFiles) {
    const path = canonical(root, file);
    assert.ok(within(root, path), 'Owned source outside root');
    assert.ok(isOwnedSourceCandidate(root, file) && isOwnedSourceCandidate(root, path), 'Ineligible owned Core source');
    assert.ok(!sources.has(path), 'Duplicate owned source path');
    assert.ok(statSync(path).isFile(), 'Owned source must be a file');
    if (!isSourceInCoverageLayer(root, path, layer)) continue;
    sources.set(path, createHash('sha256').update(readFileSync(path)).digest('hex'));
  }
  const ownedCoverage = {}, excluded = [], mappingWarnings = [];
  for (const [key, file] of Object.entries(rawCoverage)) {
    const warnings = validateFile(file);
    const path = canonical(root, key);
    assert.equal(canonical(root, file.path), path, 'Coverage key/path mismatch');
    const reason = exclusionReason(root, key, path, layer);
    if (!reason) {
      assert.ok(sources.has(path), 'Unknown owned Core source mapping');
      assert.ok(!Object.hasOwn(ownedCoverage, path), 'Duplicate canonical coverage path');
      ownedCoverage[path] = { ...structuredClone(file), path };
      mappingWarnings.push(...warnings.map(warning => ({ path: relative(root, path).split(sep).join('/'), ...warning })));
    }
    if (reason) excluded.push({ path: key, reason });
  }
  assert.ok(Object.values(ownedCoverage).some(hasHits), 'No owned source has real executed hits');
  for (const source of expectedSources) {
    const path = canonical(root, source);
    assert.ok(sources.has(path) && ownedCoverage[path] && Object.values(ownedCoverage[path].s).some(hit => hit > 0), `Missing executed source witness: ${source}`);
  }
  const nonmetricOwnedFiles = [];
  for (const path of sources.keys()) {
    const mapped = ownedCoverage[path];
    const reason = nonmetricReason(readFileSync(path, 'utf8'), path);
    const hasCounters = mapped && [mapped.s, mapped.f, mapped.b].some(counters => Object.keys(counters).length > 0);
    if (reason && hasCounters && !reason.startsWith('Data-only class')) {
      delete ownedCoverage[path];
      nonmetricOwnedFiles.push({ path: relative(root, path).split(sep).join('/'), reason });
      continue;
    }
    if (hasCounters) continue;
    assert.ok(reason, `Unmapped executable owned source: ${relative(root, path)}`);
    nonmetricOwnedFiles.push({ path: relative(root, path).split(sep).join('/'), reason });
  }
  nonmetricOwnedFiles.sort((a, b) => compare(a.path, b.path));
  const coverage = createCoverageMap(ownedCoverage);
  const mapped = Object.keys(ownedCoverage).sort(compare);
  const name = path => relative(root, path).split(sep).join('/');
  return {
    ownedCoverage, excluded, mappingWarnings, nonmetricOwnedFiles,
    mappedOwnedFiles: mapped.map(name),
    unmappedOwnedFiles: [...sources.keys()].filter(path => !Object.hasOwn(ownedCoverage, path)).sort(compare).map(name),
    files: Object.fromEntries(mapped.map(path => [name(path), summary(coverage.fileCoverageFor(path).toSummary().toJSON())])),
    aggregate: summary(coverage.getCoverageSummary().toJSON()),
    sourceHashes: Object.fromEntries([...sources].sort(([a], [b]) => compare(a, b)).map(([path, hash]) => [name(path), hash])),
  };
}
