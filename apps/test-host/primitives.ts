import { Component, importProvidersFrom } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import { bootstrapApplication } from '@angular/platform-browser';
import { RpxTranslationModule, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { BannerModule } from '@hmcts/rpx-xui-core-lib/ui/banner';
import { FormGroupModule } from '@hmcts/rpx-xui-core-lib/ui/form-group';
import { FormLabelModule } from '@hmcts/rpx-xui-core-lib/ui/form-label';
import { GovDateModule } from '@hmcts/rpx-xui-core-lib/ui/gov-date';
import { GovInputModule } from '@hmcts/rpx-xui-core-lib/ui/gov-input';

@Component({
  selector: 'core-primitives-host',
  imports: [BannerModule, FormGroupModule, FormLabelModule, GovDateModule, GovInputModule],
  template: `<main>
    <button type="button" (click)="translations.language = 'cy'">Cymraeg</button>
    <button type="button" (click)="heading = !heading">Toggle label heading</button>
    <button type="button" (click)="showBanner = !showBanner">Toggle banner</button>
    <xuilib-hmcts-banner [message]="showBanner ? 'Saved' : ''" type="success" title="Update" [showMessageIcon]="true" [messageBoldText]="true" />
    <xuilib-gov-label [config]="{label:'Case name', name:'caseName', id:'caseName', isPageHeading:heading, classes:'govuk-label--m', optional:'yes'}" />
    <input id="caseName" />
    <xuilib-gov-uk-fieldset [config]="{legend:'Shared choices', id:'shared-choices', isPageHeading:false, classes:'govuk-fieldset__legend--m'}">
      <xuilib-gov-label [config]="{label:'Shared field', name:'sharedField', id:'shared-field', isPageHeading:false, classes:'govuk-label'}" />
      <input id="shared-field" />
    </xuilib-gov-uk-fieldset>
    <xuilib-gov-label [config]="{label:'Synthetic name', name:'rawName', id:'raw-label', isPageHeading:false, classes:'govuk-label'}" />
    <input id="raw-label" />
    <xuilib-gov-label [config]="{label:'Synthetic name', name:'translatedName', id:'translated-label', isPageHeading:false, classes:'govuk-label'}" [translateLabel]="true" />
    <input id="translated-label" />
    <xuilib-gov-uk-input [config]="inputConfig" [group]="inputGroup" />
  </main>`,
})
class PrimitivesGallery {
  heading = true;
  showBanner = true;
  inputGroup = new FormGroup({ name: new FormControl('') });
  inputConfig = { id: 'input-label', name: 'name', label: 'Synthetic name', isPageHeading: false, type: 'text' };
  constructor(public translations: RpxTranslationService) {}
}
export function startPrimitivesGallery() {
  return bootstrapApplication(PrimitivesGallery, {
    providers: [importProvidersFrom(RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false }))],
  });
}
