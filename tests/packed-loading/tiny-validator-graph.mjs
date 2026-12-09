import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import ts from 'typescript';
import { applicationInitial, applicationModules } from './production-graph.mjs';

const coreSource = /hmcts-rpx-xui-core-lib-/;
const validationSource = /hmcts-rpx-xui-core-lib-forms-validation\.mjs$/;
const forbiddenSource = /hmcts-rpx-xui-core-lib-(?:case-editor|i18n|node)|@hmcts\/(?:media-viewer|ccpay-web-component)|(?:^|\/)node:/;

export function inspectTinyValidatorApplicationGraph(directory, statsPath = join(directory, '..', 'stats.json')) {
  const files = readdirSync(directory).filter(file => file.endsWith('.js'));
  assert.ok(files.length > 0, 'Tiny validator builder emitted no JavaScript');
  const code = new Map(files.map(file => [file, readFileSync(join(directory, file), 'utf8')]));
  const stats = JSON.parse(readFileSync(statsPath, 'utf8'));
  const initial = applicationInitial(stats, code, '/validator-main.ts');
  const outputs = applicationModules(stats);
  for (const file of files) assert.ok(outputs.get(file)?.size, `Missing positive builder module evidence for emitted chunk: ${file}`);
  const moduleSources = new Map([...outputs].filter(([file]) => code.has(file)));
  assert.ok(moduleSources.size > 0, 'Missing tiny validator builder module evidence');
  const retained = [...moduleSources.values()].flatMap(sources => [...sources]);
  const core = [...new Set(retained.filter(source => coreSource.test(source)))];
  assert.ok(core.some(source => validationSource.test(source)), 'Core forms validation entry was not retained');
  assert.ok(core.every(source => validationSource.test(source)), `Tiny validator retained unrelated Core entries: ${core.join(', ')}`);
  assert.ok(retained.every(source => !forbiddenSource.test(source)), 'Tiny validator retained editor, i18n, Node, Viewer or payment code');
  const initialCoreFiles = [...initial].filter(file => [...(moduleSources.get(file) ?? [])].some(source => validationSource.test(source)));
  assert.ok(initialCoreFiles.length > 0, 'Core validator code must be attributed to the initial application bundle');
  return {
    builder: 'application', initial: [...initial].sort((left, right) => left < right ? -1 : left > right ? 1 : 0),
    coreModules: core, initialCoreFiles,
    attributionScope: 'Angular application stats positive bytesInOutput module ownership in initial chunks; no retained-byte or transfer-budget measurement'
  };
}
