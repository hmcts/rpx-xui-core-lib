import { JsonPipe } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { ChangeDetectorRef, Component, importProvidersFrom } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import { bootstrapApplication } from '@angular/platform-browser';
import { of } from 'rxjs';
import { SearchLocationModule } from '@hmcts/rpx-xui-core-lib/ui/search-location';
import { BookingCheckType, LocationService, LocationByEPIMMSModel } from '@hmcts/rpx-xui-core-lib/reference/locations';
import { RefDataDataAccessService } from '@hmcts/rpx-xui-core-lib/reference/ref-data';
import type { FilterFieldConfig } from '@hmcts/rpx-xui-core-lib/ui/search-location';
import { SessionStorageService } from '@hmcts/rpx-xui-core-lib/browser/session-storage';
import { RpxTranslationModule, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';

const searchParams = new URLSearchParams(window.location.search);
const locationServiceMode = searchParams.has('location-service');
const bookingSearch = searchParams.has('booking-search');
const locationRequests: Array<{ serviceIds: string; locationType: string; searchTerm: string }> = [];
const cachedLocationRequests: string[] = [];
const cachedLocations: LocationByEPIMMSModel[] = [
  { site_name: 'Central London Hearing Centre', epimms_id: 'london-1' },
  { site_name: 'Central London Hearing Centre', epimms_id: 'london-2' },
  { site_name: 'Manchester Civil Justice Centre', epimms_id: 'manchester' },
];
declare global { interface Window { locationHarness: { requests(): Array<{ serviceIds: string; locationType: string; searchTerm: string }>; cachedRequests(): string[] } } }
window.locationHarness = {
  requests: () => locationRequests.map(request => ({ ...request })),
  cachedRequests: () => [...cachedLocationRequests],
};

@Component({ selector:'core-search-location-host', imports:[JsonPipe, SearchLocationModule], template:`<main><h1>Location search</h1>
@if (locationServiceMode) {
<button type="button" (click)="searchLocations()">Search locations</button>
<output data-testid="location-service-state">{{locationServiceState}}</output>
<pre data-testid="location-service-results">{{locationServiceResults | json}}</pre>
} @else if (cacheMode) {
<label for="cached-location">Cached location</label>
<exui-search-location inputId="cached-location" accessibleLabel="Cached location" [form]="cacheForm" [field]="cacheField" [selectedLocations]="cachedSelection" (locationSelected)="pendingCachedLocation=$event"></exui-search-location>
<button type="button" (click)="addCachedLocation()">Add cached location</button>
<pre data-testid="cached-selection">{{cachedSelection | json}}</pre>
} @else if (contract) {
<button type="button" (click)="translation.language='cy'">Cymraeg</button><button type="button" (click)="name='Changed booking location'">Change name</button><button type="button" (click)="name=''">Clear name</button><button type="button" (click)="name=null">Remove name</button>
<exui-search-location [accessibleLabel]="name" [disabled]="false" [singleMode]="true" (locationSelected)="selected=$event.site_name ?? ''; selectedId=$event.epimms_id"></exui-search-location>
<exui-search-location inputId="work-location" accessibleLabel="Work location" [singleMode]="true"></exui-search-location>
<button type="button" (click)="externalName='   '">Blank external name</button><button type="button" (click)="externalName='  Override location  '">Override external name</button><label for="external-location">External location</label><exui-search-location inputId="external-location" [accessibleLabel]="externalName" [singleMode]="true"></exui-search-location>
} @else {
@if (label) { <label for="inputLocationSearch">Find a location</label> }
<exui-search-location [disabled]="false" [singleMode]="true"
  [allowExtendedInput]="allowExtendedInput"
  [serviceIds]="bookingSearch ? 'IA,CIVIL' : (lookupRecovery ? 'SSCS,IA' : '')"
  [locationType]="lookupRecovery ? 'case-management' : ''"
  [bookingCheck]="bookingCheck"
  (locationSelected)="selected=$event.site_name ?? ''; selectedId=$event.epimms_id"></exui-search-location>
}<p data-testid="selected">{{selected}}</p><p data-testid="selected-id">{{selectedId}}</p></main>` })
class SearchGallery {
  selected = ''; selectedId = ''; label = new URLSearchParams(window.location.search).has('label'); contract = new URLSearchParams(window.location.search).has('contract');
  readonly cacheMode = new URLSearchParams(window.location.search).has('cache');
  readonly locationServiceMode = locationServiceMode;
  readonly bookingSearch = bookingSearch;
  readonly allowExtendedInput = searchParams.has('extended-input');
  readonly bookingCheck = searchParams.get('booking-search') === 'base'
    ? BookingCheckType.BOOKINGS_AND_BASE
    : (bookingSearch ? BookingCheckType.POSSIBLE_BOOKINGS : BookingCheckType.NO_CHECK);
  locationServiceState = 'idle';
  locationServiceResults: LocationByEPIMMSModel[] = [];
  readonly lookupRecovery = new URLSearchParams(window.location.search).has('lookup-recovery');
  name: string | null = 'Booking location';
  externalName: string | null = null;
  readonly cacheForm = new FormGroup({ services: new FormControl([{ key: 'IA', label: 'Immigration' }]) });
  readonly cacheField: FilterFieldConfig = { name: 'locations', type: 'find-location', minSelected: 0, maxSelected: 5, options: [], servicesField: 'services' };
  cachedSelection: LocationByEPIMMSModel[] = [];
  pendingCachedLocation?: LocationByEPIMMSModel;
  constructor(public translation: RpxTranslationService, private readonly locationService: LocationService,
    private readonly changeDetectorRef: ChangeDetectorRef) {}

  searchLocations(): void {
    this.locationServiceState = 'loading';
    this.locationService.searchLocations('CIVIL', 'hearing', 'London').subscribe({
      next: (locations) => {
        this.locationServiceResults = locations;
        this.locationServiceState = 'ready';
        this.changeDetectorRef.markForCheck();
      },
      error: () => {
        this.locationServiceResults = [];
        this.locationServiceState = 'error';
        this.changeDetectorRef.markForCheck();
      }
    });
  }

  addCachedLocation() {
    if (this.pendingCachedLocation) this.cachedSelection = [...this.cachedSelection, this.pendingCachedLocation];
  }
}
export function startSearchLocationGallery() {
  const useRealLocationService = locationServiceMode || bookingSearch || new URLSearchParams(window.location.search).has('lookup-http-failure');
  return bootstrapApplication(SearchGallery, {providers:[
    importProvidersFrom(RpxTranslationModule.forRoot({baseUrl:'/translations', debounceTimeMs:20, validity:{days:1}, testMode:false})),
    ...(useRealLocationService ? [provideHttpClient()] : [{provide:LocationService,useValue:{getAllLocations: (_url: string, serviceIds: string, locationType: string, searchTerm: string) => {
      if (!new URLSearchParams(window.location.search).has('lookup-recovery')) return of([{site_name:'Synthetic Court', epimms_id:'1'}] satisfies Partial<LocationByEPIMMSModel>[]);
      locationRequests.push({ serviceIds, locationType, searchTerm });
      const results: Record<string, Partial<LocationByEPIMMSModel>[]> = {
        London: [{site_name:'Central London Hearing Centre', epimms_id:'london'}],
        Manchester: [{site_name:'Manchester Civil Justice Centre', epimms_id:'manchester'}]
      };
      return of(results[searchTerm] ?? []);
    }}}]),
    {provide:RefDataDataAccessService,useValue:{
      getRegions: () => of([]),
      getServices: () => of([]),
      getLocations: () => of([]),
      getLocationsByServiceCode: (serviceCode: string) => {
        cachedLocationRequests.push(serviceCode);
        return of({ court_venues: cachedLocations });
      },
    }},
    ...(bookingSearch ? [] : [{provide:SessionStorageService,useValue:{getItem: () => null}}])
  ]});
}
