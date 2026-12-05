import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { JUnitReporter } from 'vitest/node';
import { fileURLToPath } from 'node:url';
import { prepareNativeFailureScreenshots, retainNativeFailureScreenshots } from './native-failure-screenshots.mjs';

export function collectVitestResults(files = [], errors = [], consoleErrors = [], reason) {
  const tests = [];
  const visit = (task, names = []) => {
    const path = task.type === 'suite' ? [...names, task.name] : names;
    if (task.type === 'test') {
      tests.push({ taskId: task.id, fullName: [...names, task.name].join(' '), ancestorTitles: names, title: task.name, status: task.result?.state ?? 'unknown' });
    }
    for (const child of task.tasks ?? []) visit(child, path);
  };
  for (const file of files) for (const task of file.tasks ?? []) visit(task);
  const vitestVersion = JSON.parse(readFileSync(new URL('../../node_modules/vitest/package.json', import.meta.url), 'utf8')).version;
  const modules = files.map(file => ({ file: file.filepath, state: file.result?.state ?? 'unknown', errors: (file.result?.errors ?? []).map(String) }));
  const complete = reason === 'passed' && modules.length > 0 && modules.every(module => module.state === 'pass' && module.errors.length === 0);
  return { schemaVersion: 1, runner: 'vitest', vitestVersion, complete, reason, modules, tests, errors: errors.map(String), consoleErrors };
}

export default class VitestEvidenceReporter extends JUnitReporter {
  constructor() {
    const receipt = process.env.XUI_VITEST_RECEIPT;
    if (!receipt) throw new Error('XUI_VITEST_RECEIPT is required for contract evidence');
    super({ outputFile: `${receipt}.xml`, addFileAttribute: true });
    this.screenshots = prepareNativeFailureScreenshots(fileURLToPath(new URL('../../', import.meta.url)), receipt);
  }

  consoleErrors = [];

  onUserConsoleLog(log) {
    if (log.type === 'stderr') this.consoleErrors.push({ taskId: log.taskId ?? null, content: log.content });
  }

  async onTestRunEnd(modules, errors, reason) {
    await super.onTestRunEnd(modules);
    const output = process.env.XUI_VITEST_RECEIPT;
    if (!output) throw new Error('XUI_VITEST_RECEIPT is required for contract evidence');
    mkdirSync(dirname(output), { recursive: true });
    const report = collectVitestResults(modules.map(module => module.task), errors, this.consoleErrors, reason);
    let retentionError;
    try {
      report.failureScreenshots = retainNativeFailureScreenshots(this.screenshots, modules.map(module => ({
        filepath: module.task.filepath, state: module.task.result?.state, outputRoot: module.project.config.root
      })));
      for (const file of report.failureScreenshots.files) {
        console.log(`Native failure screenshot retained relative to receipt directory: ${file.path}`);
      }
    } catch (error) {
      report.complete = false;
      report.failureScreenshotError = error.message;
      retentionError = error;
    }
    writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
    if (retentionError) throw retentionError;
  }
}
