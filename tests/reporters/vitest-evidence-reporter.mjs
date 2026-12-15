/// <reference lib="esnext.error" />

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { JUnitReporter } from 'vitest/node';
import { fileURLToPath } from 'node:url';
import { prepareNativeFailureScreenshots, retainNativeFailureScreenshots } from './native-failure-screenshots.mjs';

const maxErrorMessageLength = 2_048;

function formatErrorMessage(error) {
  if (typeof error === 'string' && error) {
    return error.slice(0, maxErrorMessageLength);
  }
  try {
    if (error && typeof error === 'object') {
      const message = Object.getOwnPropertyDescriptor(error, 'message')?.value;
      const nativeName = Error.isError(error)
        ? Object.getOwnPropertyDescriptor(Object.getPrototypeOf(error) ?? {}, 'name')?.value ?? 'Error'
        : '';
      const name = Object.getOwnPropertyDescriptor(error, 'name')?.value ?? nativeName;
      const label = typeof name === 'string' ? name.slice(0, maxErrorMessageLength) : '';
      const text = typeof message === 'string' ? message.slice(0, maxErrorMessageLength) : '';
      if (label || text) {
        return label && text ? `${label}: ${text}`.slice(0, maxErrorMessageLength) : label || text;
      }
    }
  } catch {
    // A reported error can be an opaque value.
  }
  return 'Vitest error without a message';
}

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
  const modules = files.map(file => ({
    file: file.filepath, state: file.result?.state ?? 'unknown', errors: (file.result?.errors ?? []).map(formatErrorMessage)
  }));
  const runErrors = errors.map(formatErrorMessage);
  const complete = reason === 'passed' && runErrors.length === 0 && modules.length > 0
    && modules.every(module => module.state === 'pass' && module.errors.length === 0);
  return { schemaVersion: 1, runner: 'vitest', vitestVersion, complete, reason, modules, tests, errors: runErrors, consoleErrors };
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
    const output = process.env.XUI_VITEST_RECEIPT;
    if (!output) throw new Error('XUI_VITEST_RECEIPT is required for contract evidence');
    mkdirSync(dirname(output), { recursive: true });
    const report = collectVitestResults(modules.map(module => module.task), errors, this.consoleErrors, reason);
    const finalizationErrors = [];
    try {
      await super.onTestRunEnd(modules);
    } catch (error) {
      report.complete = false;
      report.junitError = formatErrorMessage(error);
      finalizationErrors.push(error);
    }
    try {
      report.failureScreenshots = retainNativeFailureScreenshots(this.screenshots, modules.map(module => ({
        filepath: module.task.filepath, state: module.task.result?.state, outputRoot: module.project.config.root
      })));
      for (const file of report.failureScreenshots.files) {
        console.log(`Native failure screenshot retained relative to receipt directory: ${file.path}`);
      }
    } catch (error) {
      report.complete = false;
      report.failureScreenshotError = formatErrorMessage(error);
      finalizationErrors.push(error);
    }
    writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
    if (finalizationErrors.length > 0) throw finalizationErrors[0];
  }
}
