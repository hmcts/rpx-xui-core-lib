import { resolve } from 'node:path';
import { probeLoading } from './selective-loading-lib.mjs';

const directory = resolve('dist/core-lib');
const probes = [
  ['session', 'fesm2022/hmcts-rpx-xui-core-lib-browser-session-storage.mjs', 'SessionStorageService'],
  ['notifier', 'fesm2022/hmcts-rpx-xui-core-lib-case-notifier.mjs', 'CaseNotifier'],
  ['workbasket-filters', 'fesm2022/hmcts-rpx-xui-core-lib-case-workbasket-filters.mjs', 'WorkbasketFiltersModule'],
  ['editor', 'fesm2022/hmcts-rpx-xui-core-lib-case-editor-source.mjs', 'CaseEditorModule'],
  ['viewer', 'fesm2022/hmcts-rpx-xui-core-lib-case-editor-source.mjs', 'CaseViewerModule'],
  ['editor-body', 'fesm2022/hmcts-rpx-xui-core-lib-case-editor-body.mjs', 'BodyModule'],
  ['editor-alert', 'fesm2022/hmcts-rpx-xui-core-lib-case-editor-alert.mjs', 'AlertModule'],
  ['editor-notification-banner', 'fesm2022/hmcts-rpx-xui-core-lib-case-editor-notification-banner.mjs', 'NotificationBannerModule'],
  ['editor-footer', 'fesm2022/hmcts-rpx-xui-core-lib-case-editor-footer.mjs', 'FootersModule'],
  ['editor-header', 'fesm2022/hmcts-rpx-xui-core-lib-case-editor-header.mjs', 'HeadersModule']
];
const results = [];
for (const [name, file, symbol] of probes) results.push({ name, ...await probeLoading(directory, file, symbol) });
console.log(JSON.stringify(results, null, 2));
if (results.some(result => ['session', 'notifier', 'workbasket-filters'].includes(result.name) &&
  (result.payment || result.mediaViewer || result.editorSource || result.ngxEditor))) {
  console.error('Selective loading failed: a standalone capability pulls in editor, payment, Media Viewer or ngx-editor dependencies.');
  process.exitCode = 1;
}
const viewer = results.find(result => result.name === 'viewer');
if (viewer?.payment || viewer?.mediaViewer) {
  console.info('Case viewer dependency evidence: the viewer feature retains the editor palette closure, including Media Viewer and payment imports.');
}
const toolkitEntries = {
  'editor-body': [],
  'editor-alert': ['@hmcts/rpx-xui-core-lib/i18n'],
  'editor-notification-banner': [],
  'editor-footer': ['@hmcts/rpx-xui-core-lib/i18n'],
  'editor-header': ['@hmcts/rpx-xui-core-lib/i18n']
};
for (const [name, expected] of Object.entries(toolkitEntries)) {
  const result = results.find(entry => entry.name === name);
  if (result.payment || result.mediaViewer || result.coreEntries.some(item => !expected.includes(item)) || expected.some(item => !result.coreEntries.includes(item))) {
    console.error(`${name} selective-loading failed: ${JSON.stringify({ payment: result.payment, mediaViewer: result.mediaViewer, coreEntries: result.coreEntries, expected })}`);
    process.exitCode = 1;
  }
}
