import browserIdentity from './browser-contract-identity.cjs';
import { verifyNativeJUnitReceipts } from './native-junit.mjs';
import { jestOutcomes } from './jest-outcomes.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { currentIdentity } from './evidence-identity.mjs';
import { verifyBoundEvidence } from './evidence-lane-receipts.mjs';
import { sourceSnapshot } from './evidence-source-snapshot.mjs';
import { lstatSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const contracts = JSON.parse(readFileSync(new URL('../tests/contracts.json', import.meta.url), 'utf8'));
const expectedVitestVersion = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).devDependencies.vitest;
const counterpartProfile = JSON.parse(readFileSync(new URL('../tests/fixtures/compatibility/translation-counterpart.json', import.meta.url), 'utf8'));

export function unitOutcomes(text) {
  // This slice has only top-level node:test scenarios; nested suites need a native structured reporter.
  const outcomes = [...text.matchAll(/^(ok|not ok) (\d+) - (.+)$/gm)].map((match) => {
    const [id, directive] = match[3].split(/ # /);
    return { id, passed: match[1] === 'ok' && !directive, number: Number(match[2]) };
  });
  const plans = [...text.matchAll(/^1\.\.(\d+)$/gm)];
  const summaries = ['tests', 'pass', 'fail', 'suites', 'cancelled', 'skipped', 'todo'];
  const inconsistentSummary = summaries.some((name) => {
    const matches = [...text.matchAll(new RegExp(`^# ${name} (\\d+)$`, 'gm'))];
    const expected = name === 'tests' || name === 'pass' ? outcomes.length : 0;
    return matches.length > 1 || (['tests', 'pass', 'fail'].includes(name) && matches.length !== 1) ||
      (matches.length === 1 && Number(matches[0][1]) !== expected);
  });
  if (
    !text.startsWith('TAP version 13\n') || plans.length !== 1 || inconsistentSummary ||
    /^\s+(?:ok|not ok) \d+/m.test(text) ||
    Number(plans[0][1]) !== outcomes.length || !outcomes.length ||
    outcomes.some((entry, index) => entry.number !== index + 1) ||
    /^Bail out!/m.test(text) || /^# (?:fail|cancelled|skipped|todo) [1-9]\d*$/m.test(text)
  ) {
    throw new Error('Malformed or incomplete native TAP report/plan');
  }
  return outcomes;
}

export function browserOutcomes(report, lane = 'browser', generatedConfiguration) {
  const context = browserIdentity.browserContext(report?.config, lane, generatedConfiguration);
  if (!Array.isArray(report.errors) || report.errors.length || !Array.isArray(report.suites)) {
    throw new Error('Malformed browser report or global browser errors');
  }
  const outcomes = [];
  function visit(suites) {
    for (const suite of suites) {
      if (suite.specs !== undefined && !Array.isArray(suite.specs)) throw new Error('Malformed browser specs');
      for (const spec of suite.specs ?? []) {
        if (typeof spec.title !== 'string' || !Array.isArray(spec.tests) || !spec.tests.length) throw new Error('Malformed browser contract');
        for (const test of spec.tests) {
          outcomes.push({ id: JSON.stringify([test.projectName, spec.title]), file: browserIdentity.browserFile(spec.file, context), passed: typeof test.projectName === 'string' && test.expectedStatus === 'passed' && test.status === 'expected' && Array.isArray(test.results) && test.results.length === 1 && test.results[0].status === 'passed' });
        }
      }
      if (suite.suites !== undefined && !Array.isArray(suite.suites)) throw new Error('Malformed browser suites');
      visit(suite.suites ?? []);
    }
  }
  visit(report.suites);
  return outcomes;
}

export function vitestOutcomes(text) {
  const report = JSON.parse(text);
  const expectedParseErrorTests = new Set([
    'FieldsUtils getUserTaskFromClientContext should return null when clientContextStr is invalid JSON',
    'Case filter intake keeps Start disabled when user details are malformed',
    'Case resolver fallback migration contract prioritises case manager roles and falls back safely for malformed user details',
    'selective Workbasket Filters entry falls back to route query values when saved query JSON is malformed',
    'selective Workbasket Filters entry keeps dynamic field defaults when stored form JSON is malformed',
    'FieldsUtils remaining behavior contracts finds user task context and returns null for absent or malformed data',
    'Case event task reassignment uses the safe other-user fallback and cannot continue without a task',
    'Case history display migration contract renders the event list and updates the visible details after pointer and keyboard selection',
    'SessionStorageGuard uses the configured error route and logger for malformed JSON',
    'Migrated case-file reader lifecycle defaults to no move permission when user details are malformed',
    "EventStartGuard branch contracts does not claim another user task when userDetails is 'invalid JSON'",
    "Event-start task routing parity routes an assigned task safely when userDetails is 'invalid JSON'",
    "Event-start task routing parity does not store task completion if userDetails becomes 'invalid JSON' before task start"
  ]);
  const expectedParseError = /^\{\n  "context": \{\n    "errorName": "SyntaxError",\n  \},\n  "level": "error",\n  "message": "safeJsonParse failed to parse JSON\.",\n  "timestamp": "\d{4}-\d{2}-\d{2}T[\d:.]+Z",\n\}$/;

  if (report?.schemaVersion !== 1 || report.runner !== 'vitest' || report.vitestVersion !== expectedVitestVersion || report.complete !== true || report.reason !== 'passed' ||
    !Array.isArray(report.modules) || !report.modules.length ||
    report.modules.some(module => typeof module.file !== 'string' || module.state !== 'pass' || !Array.isArray(module.errors) || module.errors.length) ||
    !Array.isArray(report.errors) || report.errors.length || !Array.isArray(report.tests) || !report.tests.length ||
    !Array.isArray(report.consoleErrors) ||
    report.consoleErrors.some(entry => typeof entry?.content !== 'string' || typeof entry.taskId !== 'string' ||
      !expectedParseError.test(entry.content) ||
      report.tests.filter(test => test?.taskId === entry.taskId && expectedParseErrorTests.has(test.fullName)).length !== 1)) {
    throw new Error('Malformed or unsuccessful native Vitest report');
  }
  const names = new Set();
  return report.tests.map((entry) => {
    if (!entry || typeof entry.fullName !== 'string' || !entry.fullName.trim() ||
      entry.status !== 'pass' || names.has(entry.fullName)) {
      throw new Error('Malformed or unsuccessful native Vitest result');
    }
    names.add(entry.fullName);
    return { id: entry.fullName, passed: true };
  });
}

function verifyTranslationCounterpart(pkg, reportRoot) {
  const proof = pkg.translationCounterpart;
  assert.equal(proof?.schemaVersion, 1, 'Missing or invalid translation counterpart proof');
  assert.equal(proof.repository, counterpartProfile.repository, 'Translation counterpart repository differs');
  assert.equal(proof.upstreamCommit, counterpartProfile.upstreamCommit, 'Translation counterpart upstream reference differs');
  assert.equal(proof.profileSha256, createHash('sha256').update(JSON.stringify(counterpartProfile)).digest('hex'), 'Translation counterpart profile hash differs');
  assert.deepEqual(proof.sourceFiles, counterpartProfile.files, 'Translation counterpart source input hashes differ');
  const packedFiles = Object.fromEntries(['LICENCE', 'index.d.ts', 'index.mjs', 'package.json'].map(name =>
    [`package/${name}`, counterpartProfile.files[name]]));
  assert.deepEqual(proof.packedFiles, packedFiles, 'Translation counterpart packed input hashes differ');
  assert.ok(typeof proof.sha256 === 'string' && /^[a-f0-9]{64}$/.test(proof.sha256), 'Invalid translation counterpart archive hash');
  assert.deepEqual(JSON.parse(readFileSync(resolve(reportRoot, 'test-results/package-evidence/translation-counterpart.json'), 'utf8')), proof, 'Translation counterpart helper evidence differs');
  const archive = readFileSync(resolve(reportRoot, 'test-results/package-evidence/translation-counterpart/rpx-xui-translation-0.0.0-core-preview.0.tgz'));
  assert.equal(createHash('sha256').update(archive).digest('hex'), proof.sha256, 'Translation counterpart archive hash differs');
}

function packageOutcomes(report, reportRoot, expectedIdentity) {
  const pkg = report.package;
  if (report.schemaVersion !== 1 || !/^[a-f0-9]{64}$/.test(pkg?.sha256 ?? '') ||
    typeof pkg.dirty !== 'boolean' || !Array.isArray(report.tests) ||
    ['sourceSha', 'runId', 'attempt'].some((key) => typeof pkg[key] !== 'string' || !pkg[key] || pkg[key] !== expectedIdentity[key])) {
    throw new Error('Malformed package contract report or mismatched identity');
  }
  const candidate = readFileSync(resolve(reportRoot, 'test-results/package-evidence/candidate.tgz'));
  if (createHash('sha256').update(candidate).digest('hex') !== pkg.sha256) throw new Error('Package artifact hash mismatch');
  verifyTranslationCounterpart(pkg, reportRoot);
  return report.tests.map((test) => ({ id: test.id, passed: test.status === 'passed' }));
}

export function verifySuiteCompletion(reportRoot, expectedIdentity) {
  if (!expectedIdentity || ['sourceSha', 'runId', 'attempt'].some(key => typeof expectedIdentity[key] !== 'string' || !expectedIdentity[key])) throw new Error('Expected run identity is required');
  const run = JSON.parse(readFileSync(resolve(reportRoot, 'test-results/lane-provenance/run.json'), 'utf8'));
  const path = resolve(reportRoot, 'test-results/lane-provenance/completion.json');
  let completion;
  try {
    assert.ok(lstatSync(path).isFile() && !lstatSync(path).isSymbolicLink(), 'Invalid suite completion file');
    completion = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) { throw new Error('Missing or invalid suite completion evidence', { cause: error }); }
  const keys = ['sourceSha', 'runId', 'attempt', 'invocationId', 'sourceSnapshot', 'dirty'];
  if (typeof completion?.dirty !== 'boolean' || completion.schemaVersion !== 1 || completion.scope !== 'test:all' || completion.completed !== true ||
    keys.some(key => completion[key] !== run[key] || Object.hasOwn(expectedIdentity, key) && completion[key] !== expectedIdentity[key])) {
    throw new Error('Unbound or incomplete suite completion evidence');
  }
  return completion;
}

export function checkContracts(reportRoot = root, expectedIdentity) {
  verifySuiteCompletion(reportRoot, expectedIdentity);
  return checkLaneContracts(reportRoot, expectedIdentity);
}

// Provisional producer/report checks; this does not establish successful completion of test:all.
export function checkLaneContracts(reportRoot = root, expectedIdentity) {
  if (!expectedIdentity || ['sourceSha', 'runId', 'attempt'].some((key) => typeof expectedIdentity[key] !== 'string' || !expectedIdentity[key])) throw new Error('Expected run identity is required');
  verifyBoundEvidence(reportRoot, expectedIdentity);
  const parsers = { refDataUnit: unitOutcomes, locationUnit: unitOutcomes, windowUnit: unitOutcomes, cookieUnit: unitOutcomes, cookieBannerUnit: unitOutcomes, featureToggleUnit: unitOutcomes, roleUnit: unitOutcomes, i18nUnit: vitestOutcomes, editorUnit: vitestOutcomes, editorDrivers: (text) => browserOutcomes(JSON.parse(text), 'editorDrivers'), nodeUnit: unitOutcomes, nodeServerUnit: jestOutcomes, unit: unitOutcomes, browser: (text) => browserOutcomes(JSON.parse(text), 'browser'), cacheBrowser: (text) => browserOutcomes(JSON.parse(text), 'cacheBrowser'), package: (text) => packageOutcomes(JSON.parse(text), reportRoot, expectedIdentity) };
  let count = 0;
  for (const [kind, inventory] of Object.entries(contracts)) {
    const outcomes = parsers[kind](readFileSync(resolve(reportRoot, inventory.report), 'utf8'));
    for (const outcome of outcomes) {
      if (typeof outcome.id !== 'string' || !outcome.passed) throw new Error(`${kind} contract did not pass: ${outcome.id}`);
    }
    for (const required of inventory.required) {
      const id = typeof required === 'string' ? required : JSON.stringify([required.projectName, required.title]);
      const matches = outcomes.filter((outcome) => outcome.id === id);
      if (matches.length !== 1) throw new Error(`${kind} required contract must occur exactly once (missing or duplicate): ${id}`);
      if (['browser', 'cacheBrowser', 'editorDrivers'].includes(kind)) {
        if (typeof required !== 'object' || matches[0].file !== browserIdentity.expectedBrowserFile(required.file)) throw new Error(`${kind} required contract source file differs: ${id}`);
      }
      count += 1;
    }
    for (const outcome of outcomes) {
      const registered = inventory.required.some(required => (typeof required === 'string' ? required : JSON.stringify([required.projectName, required.title])) === outcome.id);
      if (!registered) throw new Error(`${kind} unregistered contract: ${outcome.id}`);
    }
  }
  return count;
}

/** Resolve explicit replay identity or the recorded local invocation without rebinding it to a fresh process. */
export function evidenceContext(args, checkoutRoot = root) {
  const options = {};
  const names = ['--report-root', '--source-sha', '--run-id', '--attempt'];
  for (let index = 0; index < args.length; index += 2) {
    const key = args[index];
    if (!names.includes(key) || Object.hasOwn(options, key) || !args[index + 1] || args[index + 1].startsWith('--')) throw new Error('Invalid replay arguments');
    options[key] = args[index + 1];
  }
  if (args.length && (args.length !== 8 || names.some((key) => !options[key]))) throw new Error('Replay requires --report-root, --source-sha, --run-id and --attempt');
  const reportRoot = options['--report-root'] ?? checkoutRoot;
  const expected = args.length ? { sourceSha: options['--source-sha'], runId: options['--run-id'], attempt: options['--attempt'] } : currentIdentity(checkoutRoot);
  const boundIdentity = JSON.parse(readFileSync(resolve(reportRoot, 'test-results/lane-provenance/run.json'), 'utf8'));
  if (!args.length && !process.env.GITHUB_RUN_ID && !process.env.CORE_EVIDENCE_RUN_ID) {
    if (boundIdentity.sourceSha !== expected.sourceSha || boundIdentity.attempt !== expected.attempt || typeof boundIdentity.runId !== 'string' || !boundIdentity.runId || boundIdentity.runId === 'local') throw new Error('Missing or mismatched local run identity');
    expected.runId = boundIdentity.runId;
  }
  if (['sourceSha', 'runId', 'attempt'].some(key => expected[key] !== boundIdentity[key]) ||
      ('invocationId' in expected && expected.invocationId && expected.invocationId !== boundIdentity.invocationId)) throw new Error('Mismatched evidence invocation');
  if (!args.length && sourceSnapshot(checkoutRoot) !== boundIdentity.sourceSnapshot) throw new Error('Source changed since evidence run began');
  return { reportRoot, expected, boundIdentity };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const context = evidenceContext(process.argv.slice(2));
    const count = checkContracts(context.reportRoot, context.expected);
    const lanes = verifyNativeJUnitReceipts(context.reportRoot, context.boundIdentity);
    console.log(`Completed suite contracts passed: ${count}; native JUnit verified: ${lanes} product lanes plus separate build/watch support`);
  } catch (error) {
    console.error(`Required-contract gate failed: ${error.message}`);
    process.exitCode = 1;
  }
}
