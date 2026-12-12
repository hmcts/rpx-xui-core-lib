import { Component } from '@angular/core';
import { JsonPipe } from '@angular/common';
import { importProvidersFrom } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { bootstrapApplication } from '@angular/platform-browser';
import { of } from 'rxjs';
import { FormControl, Validators } from '@angular/forms';
import { SessionStorageService } from '@hmcts/rpx-xui-core-lib/browser/session-storage';
import { FindAPersonService, JudicialUserModel } from '@hmcts/rpx-xui-core-lib/ui/find-person';
import { LocationByEPIMMSModel, LocationService } from '@hmcts/rpx-xui-core-lib/reference/locations';
import { SearchJudicialsModule } from '@hmcts/rpx-xui-core-lib/ui/search-judicials';
import { SearchVenueModule } from '@hmcts/rpx-xui-core-lib/ui/search-venue';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';

const judges: JudicialUserModel[] = [
  { idamId: 'judge-1', fullName: 'Alex Judge', emailId: 'alex.judge@example.test', isJudge: 'Y', isMagistrate: 'N', isPanelMember: 'N', knownAs: '', personalCode: 'J1', surname: 'Judge', title: 'Judge' },
];
const duplicateJudges: JudicialUserModel[] = [
  { idamId: 'shared-judge-1', fullName: 'Shared Judge', emailId: 'first@example.test', isJudge: 'Y', isMagistrate: 'N', isPanelMember: 'N', knownAs: '', personalCode: 'SJ1', surname: 'Judge', title: 'Judge' },
  { idamId: 'shared-judge-2', fullName: 'Shared Judge', emailId: 'second@example.test', isJudge: 'Y', isMagistrate: 'N', isPanelMember: 'N', knownAs: '', personalCode: 'SJ2', surname: 'Judge', title: 'Judge' },
];
const httpMode = new URLSearchParams(window.location.search).has('http');
const venues: LocationByEPIMMSModel[] = [
  { epimms_id: 'venue-1', court_name: 'Synthetic Hearing Centre', site_name: 'Synthetic Hearing Centre' },
  { epimms_id: 'venue-postcode', court_name: 'SW1A Postcode Court', site_name: 'SW1A Postcode Court' },
];
const duplicateVenues: LocationByEPIMMSModel[] = [
  { epimms_id: 'shared-venue-1', court_name: 'Shared Venue', site_name: 'First Shared Venue' },
  { epimms_id: 'shared-venue-2', court_name: 'Shared Venue', site_name: 'Second Shared Venue' },
];
const filteredVenues: LocationByEPIMMSModel[] = [
  venues[0],
  ...duplicateVenues,
  { epimms_id: 'nameless-venue', site_name: 'Nameless Venue' },
];

@Component({
  selector: 'core-hearing-lookups-host',
  imports: [JsonPipe, SearchJudicialsModule, SearchVenueModule],
  template: `<main>
    <h1>Hearing lookups</h1>
    <button type="button" (click)="lookupsDisabled = !lookupsDisabled">Toggle lookup availability</button>
    <section aria-labelledby="judge-heading">
      <h2 id="judge-heading">Judge</h2>
      <xuilib-search-judicials
        inputId="hearing-judge"
        accessibleLabel="Find a judge"
        serviceId="SYNTHETIC"
        [selectedJudicials]="selectedJudicials"
        [control]="judgeControl"
        [disabled]="lookupsDisabled"
        (judicialChanged)="onJudgeChanged($event)"></xuilib-search-judicials>
      <xuilib-search-judicials inputId="secondary-hearing-judge" accessibleLabel="Secondary judge" serviceId="SYNTHETIC"></xuilib-search-judicials>
      <button type="button" (click)="validateJudge()">Validate judge</button>
      <button type="button" (click)="judgeControl.reset()">Reset judge</button>
      <p data-testid="judge-validation">{{ judgeControl.hasError('required') ? 'Select a judge' : '' }}</p>
      <p data-testid="selected-judge">{{ selectedJudge }}</p>
      <pre data-testid="judge-control">{{ judgeControl.value | json }}</pre>
      <pre data-testid="selected-judge-history">{{ selectedJudgeHistory | json }}</pre>
    </section>
    <section aria-labelledby="venue-heading">
      <h2 id="venue-heading">Venue</h2>
      <xuilib-search-venue
        inputId="hearing-venue"
        accessibleLabel="Find a venue"
        locationType="hearing"
        serviceIds="SYNTHETIC"
        [selectedLocations]="selectedLocations"
        [control]="venueControl"
        [disabled]="lookupsDisabled"
        (locationChanged)="onVenueChanged($event)"></xuilib-search-venue>
      <button type="button" (click)="selectExistingVenue()">Select existing venue</button>
      <button type="button" (click)="venueControl.reset()">Add venue</button>
      <button type="button" (click)="validateVenue()">Validate venue</button>
      <p data-testid="venue-validation">{{ venueControl.hasError('required') ? 'Select a venue' : '' }}</p>
      <label for="secondary-hearing-venue">Secondary venue</label>
      <xuilib-search-venue inputId="secondary-hearing-venue" locationType="hearing" serviceIds="SYNTHETIC"></xuilib-search-venue>
      <p data-testid="selected-venue">{{ selectedVenue }}</p>
    </section>
  </main>`,
})
class HearingLookupsGallery {
  public selectedJudicials: JudicialUserModel[] = [];
  public judgeControl = new FormControl<JudicialUserModel | null>(null);
  public venueControl = new FormControl<LocationByEPIMMSModel | null>(null);
  public selectedLocations: LocationByEPIMMSModel[] = [];
  public lookupsDisabled = false;
  public selectedJudge = '';
  public selectedJudgeHistory: JudicialUserModel[] = [];
  public selectedVenue = '';

  public validateJudge(): void {
    this.judgeControl.setValidators(Validators.required);
    this.judgeControl.updateValueAndValidity();
  }

  public validateVenue(): void {
    this.venueControl.setValidators(Validators.required);
    this.venueControl.updateValueAndValidity();
  }

  public selectExistingVenue(): void {
    this.selectedLocations = [venues[0]];
  }

  public onJudgeChanged(judicial?: JudicialUserModel): void {
    if (judicial) {
      this.selectedJudge = judicial.fullName;
      this.selectedJudgeHistory.push(judicial);
    }
  }

  public onVenueChanged(location?: LocationByEPIMMSModel): void {
    if (location) this.selectedVenue = location.court_name ?? '';
  }
}

export function startHearingLookupsGallery() {
  return bootstrapApplication(HearingLookupsGallery, {
    providers: [
      importProvidersFrom(RpxTranslationModule.forRoot({ baseUrl: '/translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false })),
      ...(httpMode ? [provideHttpClient(), SessionStorageService] : [
        { provide: FindAPersonService, useValue: { searchJudicial: (term: string) => of(term === 'Shared Judge' ? duplicateJudges : term.length >= 3 ? judges : []) } }
      ]),
      { provide: LocationService, useValue: { searchLocations: (serviceIds: string, locationType: string, term: string) => of(serviceIds && locationType && term.length >= 3 ? term === 'filtered' ? filteredVenues : term === 'Shared Venue' ? duplicateVenues : term === 'recover' ? [{ epimms_id: 'recovered-venue', court_name: 'Recovered Venue', site_name: 'Recovered Venue' }] : venues.filter(venue => venue.court_name?.toLowerCase().includes(term.toLowerCase()) || term.toLowerCase() === 'court') : []) } },
    ],
  });
}
