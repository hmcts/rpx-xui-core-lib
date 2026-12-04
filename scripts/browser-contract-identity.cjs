const { realpathSync } = require('node:fs');

const browserDefinitions = Object.freeze({
  browser: { config: 'tests/browser/playwright.config.mjs', testRoot: 'tests' },
  cacheBrowser: { config: 'tests/cache-upgrade/playwright.config.mjs', testRoot: 'tests/cache-upgrade' },
  editorDrivers: { config: 'tests/editor/playwright.config.mjs', testRoot: 'tests/editor' },
  visual: { config: 'tests/visual/playwright.config.mjs', testRoot: 'tests/visual' },
  scheduled: { config: 'tests/scheduled-browser/playwright.config.mjs', testRoot: 'tests/browser' },
  packedLoading: { config: 'tests/packed-loading/playwright.config.mjs', testRoot: 'tests/packed-loading' },
  packageCaseIntake: { config: 'tests/package/case-intake/playwright.config.mjs', testRoot: 'tests/package/case-intake' },
  packageQualification: { config: 'tests/package/query-qualification/playwright.config.mjs', testRoot: 'tests/package/query-qualification' },
  packageSearchResults: { config: 'tests/package/search-results/playwright.config.mjs', testRoot: 'tests/package/search-results' },
  packageCsp: { config: null, testRoot: 'tests/browser/node-security' },
});

function pathParts(input) {
  if (typeof input !== 'string' || !input || /[\u0000-\u001f\u007f]/.test(input)) throw new Error('Missing or invalid browser source file');
  let value = input.replaceAll('\\', '/');
  if (/^[A-Za-z]:\//.test(value)) value = value[0].toLowerCase() + value.slice(1);
  const prefix = /^[a-z]:\//.test(value) ? value.slice(0, 3) : value.startsWith('//') ? '//' : value.startsWith('/') ? '/' : '';
  const components = value.slice(prefix.length).split('/');
  if (components.some(part => !part || part === '.' || part === '..' || part.includes(':'))) throw new Error('Invalid browser source file path');
  return { value, absolute: Boolean(prefix) };
}

function absolutePath(input) {
  const parsed = pathParts(input);
  if (!parsed.absolute) throw new Error('Browser source context must be absolute');
  // Existing local aliases may be resolved; absent remote CI paths remain valid lexical evidence paths.
  if (process.platform === 'win32' || parsed.value.startsWith('/')) {
    try { return pathParts(realpathSync.native(parsed.value)).value; }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  return parsed.value;
}

function expectedBrowserFile(file) {
  const parsed = pathParts(file);
  if (parsed.absolute || parsed.value !== file || !parsed.value.startsWith('tests/')) throw new Error('Browser contract file must be canonical repository-relative source');
  return parsed.value;
}

// Generated paths come from the cohort launcher, never from the report being checked.
function browserContext(config, lane, generatedConfiguration) {
  const definition = browserDefinitions[lane];
  if (!definition) throw new Error('Unknown browser evidence lane');
  const configFile = absolutePath(config?.configFile);
  let repository;
  if (definition.config === null) {
    if (!generatedConfiguration) throw new Error('Generated browser configuration context is required');
    if (configFile !== absolutePath(generatedConfiguration.configFile)) throw new Error('Browser evidence configuration file differs from its generated configuration');
    repository = absolutePath(generatedConfiguration.repository);
  } else {
    if (generatedConfiguration !== undefined) throw new Error('Generated configuration cannot override a fixed browser evidence lane');
    const suffix = `/${definition.config}`;
    if (!configFile.endsWith(suffix)) throw new Error('Browser evidence configuration file differs from its lane');
    repository = configFile.slice(0, -suffix.length);
  }
  const testRoot = `${repository}/${definition.testRoot}`;
  if (absolutePath(config?.rootDir) !== testRoot) throw new Error('Browser evidence source root differs from its configuration');
  return { repository, testRoot };
}

function browserFile(file, context) {
  const parsed = pathParts(file);
  const absolute = absolutePath(parsed.absolute ? parsed.value : `${context.testRoot}/${parsed.value}`);
  if (!absolute.startsWith(`${context.testRoot}/`)) throw new Error('Browser source file is outside its configured root');
  return expectedBrowserFile(absolute.slice(context.repository.length + 1));
}

function reporterFile(file, context) {
  if (!pathParts(file).absolute) throw new Error('Reporter browser location must be an absolute source file');
  return browserFile(file, context);
}

module.exports = { browserDefinitions, browserContext, browserFile, expectedBrowserFile, reporterFile };
