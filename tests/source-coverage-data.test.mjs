import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { summarizeSourceCoverage } from '../scripts/source-coverage-data.mjs';

const location = (line, endColumn = 1) => ({ start: { line, column: 0 }, end: { line, column: endColumn } });
/** @returns {Record<string, any>} Deliberately mutable wire data for malformed-artifact controls. */
function record(path) {
  return {
    path,
    statementMap: { 0: location(2), 1: location(4) },
    fnMap: {
      0: { name: 'hit', decl: location(1), loc: location(1) },
      1: { name: 'missed', decl: location(4), loc: location(4) },
    },
    branchMap: { 0: { type: 'cond-expr', loc: location(2), locations: [location(2), location(2)] } },
    s: { 0: 5, 1: 0 }, f: { 0: 5, 1: 0 }, b: { 0: [5, 0] },
  };
}
function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'source-coverage-data-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const files = ['projects/core-lib/feature.ts', 'projects/core-lib/types.ts', 'projects/core-lib/public-api.ts'];
  for (const [index, file] of files.entries()) {
    const path = join(root, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, index === 0 ? 'export function hit() {\n return true;\n}\nexport function missed() {}\n' : 'export interface Shape {}\n');
  }
  const path = join(root, files[0]);
  const options = { root, layer: 'all', ownedFiles: files, rawCoverage: { [path]: record(path) }, expectedSources: [files[0]] };
  return { root, files, path, options, run: () => summarizeSourceCoverage(options) };
}

test('retains unexecuted functions and branch slots and measures only mapped owned source', t => {
  const { path, files, options, run } = fixture(t);
  const original = structuredClone(options.rawCoverage);
  const result = run();
  assert.deepEqual(result.mappedOwnedFiles, [files[0]]);
  assert.deepEqual(result.unmappedOwnedFiles, [files[2], files[1]]);
  assert.deepEqual(result.aggregate, Object.fromEntries(['lines', 'statements', 'functions', 'branches'].map(name =>
    [name, { total: 2, covered: 1, skipped: 0, pct: 50 }])));
  assert.equal(result.ownedCoverage[path].f[1], 0);
  assert.deepEqual(result.ownedCoverage[path].b[0], [5, 0]);
  assert.deepEqual(options.rawCoverage, original);
  assert.equal(result.files[files[0]].functions.covered, 1);
  for (const file of files) assert.equal(result.sourceHashes[file], createHash('sha256').update(readFileSync(join(options.root, file))).digest('hex'));
});

test('empty metric denominators are unknown and do not turn type-only files into 100 percent', t => {
  const { files, options, run } = fixture(t);
  const path = join(options.root, files[1]);
  options.rawCoverage[path] = { path, statementMap: {}, fnMap: {}, branchMap: {}, s: {}, f: {}, b: {} };
  options.rawCoverage[options.root + '/' + files[0]].fnMap = {};
  options.rawCoverage[options.root + '/' + files[0]].f = {};
  const result = run();
  assert.deepEqual(result.files[files[1]].lines, { total: 0, covered: 0, skipped: 0, pct: null });
  assert.equal(result.aggregate.functions.pct, null);
  assert.deepEqual(result.unmappedOwnedFiles, [files[2]]);
});

test('retains field-only model classes as owned sources without inventing V8 counters', t => {
  const { root, options, run } = fixture(t);
  const file = 'projects/core-lib/data-model.ts';
  const path = join(root, file);
  writeFileSync(path, 'class Base {}\nexport class DataModel extends Base { id: string; amount?: number; }\n');
  // The local Base class has an executable declaration, so it is not a passive model.
  options.ownedFiles.push(file);
  options.rawCoverage[path] = { path, statementMap: {}, fnMap: {}, branchMap: {}, s: {}, f: {}, b: {} };
  assert.throws(run, /Unmapped executable owned source/);
  writeFileSync(path, 'import type { Shape } from "./types";\nexport class DataModel { id: string; value?: Shape; }\n');
  const result = run();
  assert.ok(result.mappedOwnedFiles.includes(file));
  assert.ok(result.nonmetricOwnedFiles.some(item => item.path === file && item.reason.includes('Data-only class')));
  assert.deepEqual(result.files[file].statements, { total: 0, covered: 0, skipped: 0, pct: null });
  writeFileSync(path, 'export class DataModel { id = "active"; }\n');
  assert.throws(run, /Unmapped executable owned source/);
  writeFileSync(path, 'export class DataModel { read() { return 1; } }\n');
  assert.throws(run, /Unmapped executable owned source/);
  writeFileSync(path, 'export class DataModel extends runtimeFactory() { id: string; }\n');
  assert.throws(run, /Unmapped executable owned source/);
  writeFileSync(path, 'export class DataModel { [runtimeFactory()]!: string; }\n');
  assert.throws(run, /Unmapped executable owned source/);
  writeFileSync(path, 'import "./feature"; export class DataModel { id: string; }\n');
  assert.throws(run, /Unmapped executable owned source/);
});

test('preserves V8 Infinity end columns serialized as null without inventing source positions', t => {
  const { path, options, run } = fixture(t);
  options.rawCoverage[path].statementMap[0].end.column = null;
  options.rawCoverage[path].fnMap[0].loc.end.column = null;
  options.rawCoverage[path].branchMap[0].locations[1].end.column = null;
  const result = run();
  assert.equal(result.ownedCoverage[path].statementMap[0].end.column, null);
  assert.equal(result.aggregate.functions.pct, 50);
});

test('excludes vendor, generated JavaScript, specs, declarations and application source explicitly', t => {
  const { root, options, run } = fixture(t);
  const paths = ['node_modules/vendor/file.ts', 'dist/test-out/test.js', 'projects/core-lib/test.spec.ts', 'projects/core-lib/other.test.ts', 'projects/core-lib/types.d.ts', 'apps/host.ts'];
  for (const file of paths) options.rawCoverage[join(root, file)] = record(join(root, file));
  const result = run();
  assert.equal(result.excluded.length, 6);
  assert.ok(result.excluded.every(item => typeof item.reason === 'string' && item.reason.length > 0));
  assert.equal(result.aggregate.functions.total, 2);
});

/** @type {Array<[string, (options: any) => void, RegExp]>} */
const invalidArtifacts = [
  ['empty map', o => { o.rawCoverage = {}; }, /empty/i],
  ['array payload', o => { o.rawCoverage = []; }, /object/i],
  ['fake file payload', o => { o.rawCoverage[Object.keys(o.rawCoverage)[0]] = {}; }, /path|coverage/i],
  ['counter/map ID mismatch', o => { o.rawCoverage[Object.keys(o.rawCoverage)[0]].s.extra = 1; }, /IDs|counter/i],
  ['missing function counter', o => { delete o.rawCoverage[Object.keys(o.rawCoverage)[0]].f[1]; }, /IDs|counter/i],
  ['branch slot mismatch', o => { o.rawCoverage[Object.keys(o.rawCoverage)[0]].b[0].pop(); }, /branch/i],
  ['negative statement count', o => { o.rawCoverage[Object.keys(o.rawCoverage)[0]].s[0] = -1; }, /counter/i],
  ['nonnumeric function count', o => { o.rawCoverage[Object.keys(o.rawCoverage)[0]].f[0] = '5'; }, /counter/i],
  ['infinite branch count', o => { o.rawCoverage[Object.keys(o.rawCoverage)[0]].b[0][0] = Infinity; }, /counter/i],
  ['invalid source position', o => { o.rawCoverage[Object.keys(o.rawCoverage)[0]].statementMap[0].start.column = null; }, /location/i],
  ['mismatched file path', o => { o.rawCoverage[Object.keys(o.rawCoverage)[0]].path = join(o.root, 'other.ts'); }, /path/i],
  ['missing executed witness', o => { o.expectedSources = [o.ownedFiles[1]]; }, /witness/i],
  ['all zero counters', o => { const c = o.rawCoverage[Object.keys(o.rawCoverage)[0]]; c.s = { 0: 0, 1: 0 }; c.f = { 0: 0, 1: 0 }; c.b = { 0: [0, 0] }; }, /hits|executed/i],
];
for (const [name, mutate, message] of invalidArtifacts) {
  test(`rejects ${name}`, t => {
    const { options } = fixture(t);
    mutate(options);
    assert.throws(() => summarizeSourceCoverage(options), message);
  });
}

test('rejects vendor-only data even when its counters have hits', t => {
  const { root, options } = fixture(t);
  const vendor = join(root, 'node_modules/vendor.js');
  options.rawCoverage = { [vendor]: record(vendor) };
  assert.throws(() => summarizeSourceCoverage(options), /owned.*hits|owned.*executed/i);
});

test('rejects unknown Core sources rather than treating arbitrary source-map paths as coverage', t => {
  const { root, options } = fixture(t);
  const unknown = join(root, 'projects/core-lib/unknown.ts');
  writeFileSync(unknown, 'export const unknown = true;\n');
  options.rawCoverage[unknown] = record(unknown);
  assert.throws(() => summarizeSourceCoverage(options), /unknown.*owned|unknown.*Core/i);
});

test('rejects foreign-clone source mappings and owned symlinks escaping the supplied root', t => {
  const { root, options } = fixture(t);
  const outside = mkdtempSync(join(tmpdir(), 'source-coverage-outside-'));
  t.after(() => rmSync(outside, { recursive: true, force: true }));
  const path = join(outside, 'foreign.ts');
  writeFileSync(path, 'export const outside = true;\n');
  options.rawCoverage[path] = record(path);
  assert.throws(() => summarizeSourceCoverage(options), /outside.*root/i);
  delete options.rawCoverage[path];
  const link = join(root, 'projects/core-lib/link.ts');
  symlinkSync(path, link);
  options.ownedFiles.push(link);
  assert.throws(() => summarizeSourceCoverage(options), /outside.*root/i);
});

test('requires each declared executed witness to have its own real hit', t => {
  const { root, files, options } = fixture(t);
  const path = join(root, files[1]);
  options.rawCoverage[path] = { path, statementMap: { 0: location(1) }, fnMap: {}, branchMap: {}, s: { 0: 0 }, f: {}, b: {} };
  options.expectedSources.push(files[1]);
  assert.throws(() => summarizeSourceCoverage(options), /witness/i);
});

test('retains implicit branch alternatives with unknown source positions and zero hits', t => {
  const { path, options, run } = fixture(t);
  const unknown = { start: {}, end: {} };
  options.rawCoverage[path].branchMap[0].locations[1] = unknown;
  const result = run();
  assert.deepEqual(result.ownedCoverage[path].branchMap[0].locations[1], unknown);
  assert.deepEqual(result.ownedCoverage[path].b[0], [5, 0]);
  assert.equal(result.aggregate.branches.total, 2);
  assert.equal(result.aggregate.branches.pct, 50);
});

test('rejects sparse branch counters and partially missing branch source positions', t => {
  const { path, options } = fixture(t);
  delete options.rawCoverage[path].b[0][1];
  assert.throws(() => summarizeSourceCoverage(options), /counter/i);
  options.rawCoverage[path].b[0][1] = 0;
  options.rawCoverage[path].branchMap[0].locations[1] = { start: { line: 2 }, end: {} };
  assert.throws(() => summarizeSourceCoverage(options), /location/i);
});

test('excludes internal fixtures and public case/testing helpers from production metrics', t => {
  const { root, options } = fixture(t);
  const helper = join(root, 'projects/core-lib/case/testing/lib/data.mock.ts');
  mkdirSync(dirname(helper), { recursive: true });
  writeFileSync(helper, 'export const data = {};\n');
  options.rawCoverage[helper] = { path: helper, statementMap: { 0: location(1) }, fnMap: {}, branchMap: {}, s: { 0: 1 }, f: {}, b: {} };
  for (const file of ['node/internal.mock.ts', 'node/test/fixture.ts', 'node/__tests__/fixture.ts', 'case/editor-source/test-data/fixture.ts']) {
    const path = join(root, 'projects/core-lib', file);
    options.rawCoverage[path] = record(path);
  }
  const result = summarizeSourceCoverage(options);
  assert.ok(!result.mappedOwnedFiles.includes('projects/core-lib/case/testing/lib/data.mock.ts'));
  assert.equal(result.excluded.length, 5);
});

test('does not count a node_modules symlink as a second owned source', t => {
  const { root, path, options } = fixture(t);
  const alias = join(root, 'node_modules/vendor.ts');
  mkdirSync(dirname(alias), { recursive: true });
  symlinkSync(path, alias);
  options.rawCoverage[alias] = record(alias);
  const result = summarizeSourceCoverage(options);
  assert.equal(result.mappedOwnedFiles.length, 1);
  assert.equal(result.excluded[0].reason, 'dependency');
  assert.equal(result.aggregate.functions.total, 2);
});

test('preserves the real WorkAllocation provider reversed range and reports a mapping warning', t => {
  const { root, options } = fixture(t);
  const file = 'projects/core-lib/work-allocation.service.ts';
  const path = join(root, file);
  writeFileSync(path, readFileSync(new URL('../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/work-allocation.service.ts', import.meta.url)));
  const originalRange = { start: { line: 17, column: 32 }, end: { line: 15, column: 13 } };
  options.ownedFiles.push(file);
  options.rawCoverage[path] = { path, statementMap: { 85: originalRange }, fnMap: {}, branchMap: {}, s: { 85: 1 }, f: {}, b: {} };
  const result = summarizeSourceCoverage(options);
  assert.deepEqual(result.ownedCoverage[path].statementMap[85], originalRange);
  assert.deepEqual(result.mappingWarnings, [{ path: file, id: '85', kind: 'statement', originalRange }]);
});

test('missing executable owned source blocks acceptance instead of disappearing from its denominator', t => {
  const { root, options } = fixture(t);
  const file = 'projects/core-lib/uncovered.ts'; writeFileSync(join(root, file), 'export function uncovered(flag: boolean) { return flag ? 1 : 2; }');
  options.ownedFiles.push(file); assert.throws(() => summarizeSourceCoverage(options), /unmapped executable/i);
});
test('Editor ownership excludes i18n, public testing helpers and unrelated UI capability', t => {
  const { root } = fixture(t);
  const files = ['case/editor-tabs/component.ts', 'i18n/translation.ts', 'case/testing/helper.ts', 'ui/component.ts'].map(path => `projects/core-lib/${path}`);
  for (const file of files) { mkdirSync(dirname(join(root, file)), { recursive: true }); writeFileSync(join(root, file), 'export const value = 1;'); }
  const rawCoverage = Object.fromEntries(files.map(file => [join(root, file), record(join(root, file))]));
  const result = summarizeSourceCoverage({ root, layer: 'editor', ownedFiles: files.filter(file => !file.includes('/testing/')), rawCoverage });
  assert.deepEqual(result.mappedOwnedFiles, [files[0]]);
  assert.equal(result.aggregate.functions.total, 2);
  assert.equal(result.excluded.length, 3);
});
test('narrow nonmetric classification excludes erased and pure re-export source but not runtime constructs', t => {
  const { root, options } = fixture(t);
  for (const [name, source] of [['types', 'export interface Model { value: string; }'], ['barrel', "export * from './feature';"], ['ambient', 'export declare const value: string;']]) {
    const path = `projects/core-lib/${name}-nonmetric.ts`; writeFileSync(join(root, path), source); options.ownedFiles.push(path);
  }
  const result = summarizeSourceCoverage(options); assert.equal(result.nonmetricOwnedFiles.length, 5);
  for (const source of ['export const value = 1;', 'export class Model {}', 'export enum Value { A, B }', "export * from './feature'; console.log('side effect');", "import './feature';"]) {
    const path = 'projects/core-lib/runtime.ts'; writeFileSync(join(root, path), source);
    assert.throws(() => summarizeSourceCoverage({ ...options, ownedFiles: [...options.ownedFiles, path] }), /unmapped executable/i);
  }
});

test('provider counters cannot make a pure re-export barrel executable', t => {
  const { root, options } = fixture(t);
  const file = 'projects/core-lib/barrel.ts';
  writeFileSync(join(root, file), "export { value } from './feature';\n");
  options.ownedFiles.push(file);
  options.rawCoverage[join(root, file)] = record(join(root, file));
  const result = summarizeSourceCoverage(options);
  assert.deepEqual(result.mappedOwnedFiles, ['projects/core-lib/feature.ts']);
  assert.ok(result.nonmetricOwnedFiles.some(item => item.path === file));
});

test('an empty map cannot stand in for executable owned source coverage', t => {
  const { root, options } = fixture(t), file = 'projects/core-lib/runtime.ts';
  const path = join(root, file); writeFileSync(path, 'export class Model {}'); options.ownedFiles.push(file);
  options.rawCoverage[path] = { path, statementMap: {}, fnMap: {}, branchMap: {}, s: {}, f: {}, b: {} };
  assert.throws(() => summarizeSourceCoverage(options), /unmapped executable/i);
});

test('source summaries require explicit capability ownership rather than silently mixing layers', t => {
  const { options } = fixture(t); delete options.layer;
  assert.throws(() => summarizeSourceCoverage(options), /ownership layer/);
});
