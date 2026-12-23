import assert from 'node:assert/strict';

export function entryDeclaration(manifest, entry) {
  assert.match(entry, /^\.\/[a-z0-9/-]+$/);
  const name = entry.slice(2);
  const types = manifest.exports[entry]?.types;
  assert.ok([
    `./${name}/index.d.ts`,
    `./types/hmcts-rpx-xui-core-lib-${name.replaceAll('/', '-')}.d.ts`,
  ].includes(types), `Unexpected declaration path for ${entry}: ${types}`);
  return types.slice(2);
}
