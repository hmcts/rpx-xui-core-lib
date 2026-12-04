import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import identity from './browser-contract-identity.cjs';

export function bindBrowserContractFiles(inventory, declarations) {
  const bound = structuredClone(inventory);
  for (const lane of ['browser', 'cacheBrowser', 'editorDrivers']) {
    const report = declarations[lane];
    assert.deepEqual(report?.errors, [], `${lane} discovery failed`);
    const context = identity.browserContext(report.config, lane);
    const byPair = new Map();
    const visit = suites => {
      assert.ok(Array.isArray(suites), 'Missing browser declaration suites');
      for (const suite of suites) {
        for (const spec of suite.specs ?? []) for (const project of spec.tests ?? []) {
          assert.ok(Array.isArray(project.results) && project.results.length === 0, 'File bindings require fresh unexecuted Playwright --list declarations');
          const key = JSON.stringify([project.projectName, spec.title]);
          assert.ok(!byPair.has(key), `Ambiguous declared browser contract: ${key}`);
          byPair.set(key, identity.browserFile(spec.file, context));
        }
        visit(suite.suites ?? []);
      }
    };
    visit(report.suites);
    const required = bound[lane]?.required;
    assert.ok(Array.isArray(required) && required.length, `Missing ${lane} inventory`);
    const seen = new Set();
    for (const contract of required) {
      const key = JSON.stringify([contract.projectName, contract.title]);
      assert.ok(!seen.has(key), `Duplicate required browser contract: ${key}`);
      seen.add(key);
      assert.ok(byPair.has(key), `Required browser contract was not declared: ${key}`);
      const file = byPair.get(key);
      if (Object.hasOwn(contract, 'file')) assert.equal(identity.expectedBrowserFile(contract.file), file, `Declared browser source file changed; review its binding: ${key}`);
      contract.file = file;
    }
    assert.equal(seen.size, byPair.size, `${lane} contains unregistered browser declarations`);
  }
  return bound;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assert.equal(process.argv.length, 2, 'Binding migration takes no arguments and writes proposed JSON to stdout');
  const root = fileURLToPath(new URL('../', import.meta.url));
  const declarations = Object.fromEntries(['browser', 'cacheBrowser', 'editorDrivers'].map(lane => [lane,
    JSON.parse(execFileSync(process.execPath, ['node_modules/@playwright/test/cli.js', 'test', '-c', identity.browserDefinitions[lane].config, '--list', '--reporter=json'], { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }))]));
  console.log(JSON.stringify(bindBrowserContractFiles(JSON.parse(readFileSync(resolve(root, 'tests/contracts.json'), 'utf8')), declarations), null, 2));
}
