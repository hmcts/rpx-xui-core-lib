import { Component, importProvidersFrom } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { RouterModule } from '@angular/router';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { TabsModule } from '@hmcts/rpx-xui-core-lib/case/editor-tabs';

@Component({
  selector: 'core-test-host',
  imports: [TabsModule],
  template: `<main>
    <h1>Toolkit tabs</h1>
    <cut-tabs ariaLabel="Case sections">
      <cut-tab id="details" title="Details"><p>Details content</p></cut-tab>
      <cut-tab id="history" title="History"><p>History content</p></cut-tab>
    </cut-tabs>
  </main>`,
})
class ToolkitTabsGallery {}

export function startToolkitTabsGallery() {
  return bootstrapApplication(ToolkitTabsGallery, {
    providers: [importProvidersFrom(
      RouterModule.forRoot([{ path: 'toolkit-tabs', component: ToolkitTabsGallery }]),
      RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false }),
    )],
  });
}
