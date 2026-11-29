import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import semver from 'semver';

export const expressMinimum = '5.3.0';
export const bodyParserRange = '^2.4.0';
const qsRange = '^6.16.2';

/** @param {NodeJS.Require} fromServer */
export function checkNodeHttpDependencies(fromServer) {
  const expressManifest = fromServer.resolve('express/package.json');
  const fromExpress = createRequire(expressManifest);
  const bodyParserManifest = fromExpress.resolve('body-parser/package.json');
  const fromBodyParser = createRequire(bodyParserManifest);
  const versions = {
    express: fromServer(expressManifest).version,
    bodyParser: fromExpress(bodyParserManifest).version,
    expressQs: fromExpress('qs/package.json').version,
    bodyParserQs: fromBodyParser('qs/package.json').version,
  };
  assert.ok(semver.satisfies(versions.express, `^${expressMinimum}`), `Express resolves to ${versions.express}, expected ^${expressMinimum}`);
  assert.ok(semver.satisfies(versions.bodyParser, bodyParserRange), `Express resolves body-parser to ${versions.bodyParser}, expected ${bodyParserRange}`);
  assert.ok(semver.satisfies(versions.expressQs, qsRange), `Express resolves qs to ${versions.expressQs}, expected ${qsRange}`);
  assert.ok(semver.satisfies(versions.bodyParserQs, qsRange), `Express's body-parser resolves qs to ${versions.bodyParserQs}, expected ${qsRange}`);
  return versions;
}
