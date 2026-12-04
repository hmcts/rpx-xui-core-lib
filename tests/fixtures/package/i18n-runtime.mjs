import '@angular/compiler';
import assert from 'node:assert/strict';
import * as canonical from '@hmcts/rpx-xui-core-lib/i18n';
// The installed old-name tarball is packed from the pinned owning repository.
const legacyPackage = 'rpx-xui-translation';
const facade = await import(legacyPackage);

assert.deepEqual(Object.keys(facade), Object.keys(canonical));
for (const name of Object.keys(canonical)) {
  assert.equal(typeof canonical[name], name === 'YesOrNoValue' ? 'object' : 'function');
  assert.equal(facade[name], canonical[name], `${name} must retain canonical identity`);
}
const config = new canonical.RpxTranslationConfig();
config.baseUrl = '/translations';
config.validity = { days: 1 };
const root = facade.RpxTranslationModule.forRoot(config);
assert.equal(root.ngModule, canonical.RpxTranslationModule);
const configProviders = root.providers.filter(provider => provider?.provide === canonical.RpxTranslationConfig);
assert.equal(configProviders.length, 1, 'Root must provide the canonical configuration exactly once');
assert.equal(configProviders[0].useValue, config);
assert.equal(root.providers.filter(provider => provider === canonical.RpxTranslationService).length, 1, 'Root must provide the canonical service exactly once');
assert.equal(facade.RpxTranslationModule.forChild().providers, undefined);
console.log('Installed owning-repository counterpart preserves canonical class and provider identities');
