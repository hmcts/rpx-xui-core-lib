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
    <button type="button" (click)="showBannerTitle = !showBannerTitle">Toggle banner title</button>
    <xuilib-hmcts-banner [message]="showBanner ? 'Saved' : ''" type="success" [title]="showBannerTitle ? 'Update' : ''" [showMessageIcon]="true" [messageBoldText]="true" />
    @if (commonlibCoverageMode) {
      <div data-testid="feedback-success"><xuilib-hmcts-banner message="The action was saved" type="success" title="Completed" [showMessageIcon]="true" /></div>
      <div data-testid="feedback-warning"><xuilib-hmcts-banner message="Action needs attention" type="warning" /></div>
    }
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
    <xuilib-gov-uk-form-group-wrapper data-testid="form-group-demo" group="wrapped-options-form-group" [config]="wrappedOptionsConfig" [error]="wrappedOptionsError">
      <label><input type="checkbox"> Wrapped option</label>
    </xuilib-gov-uk-form-group-wrapper>
  </main>`,
})
class PrimitivesGallery {
  readonly commonlibCoverageMode = new URL(window.location.href).searchParams.has('commonlibCoverage');
  heading = true;
  showBanner = true;
  showBannerTitle = true;
  inputGroup = new FormGroup({ name: new FormControl('') });
  inputConfig = { id: 'input-label', name: 'name', label: 'Synthetic name', isPageHeading: false, type: 'text' };
  wrappedOptionsConfig = { id: 'wrapped-options', key: 'wrapped-options', legend: 'Wrapped options', hint: 'The wrapper owns this hint.', isPageHeading: false };
  wrappedOptionsError = { isInvalid: true, messages: ['Choose at least one option'] };
  constructor(public translations: RpxTranslationService) {}
}
export function startPrimitivesGallery() {
  return bootstrapApplication(PrimitivesGallery, {
    providers: [importProvidersFrom(RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false }))],
  });
}
