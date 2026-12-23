import { provideHttpClient } from '@angular/common/http';
import { ChangeDetectorRef, Component, Injector } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { forkJoin } from 'rxjs';
import { RefDataService } from '@hmcts/rpx-xui-core-lib/reference/ref-data';

@Component({
  selector: 'core-reference-data-contracts-host',
  template: `<main>
    <h1>Reference data contracts</h1>
    <button type="button" (click)="loadReferenceData()">Load reference data</button>
    <button type="button" (click)="loadLocations()">Load locations</button>
    <button type="button" (click)="loadLocationsConcurrently()">Load locations concurrently</button>
    <button type="button" (click)="loadMultipleLocations()">Load multiple locations</button>
    <output data-testid="reference-data-state">{{ referenceDataState }}</output>
    <output data-testid="reference-data-error">{{ referenceDataError }}</output>
    <output data-testid="regions">{{ regions }}</output>
    <output data-testid="services">{{ services }}</output>
    <output data-testid="locations">{{ locations }}</output>
    <output data-testid="locations-state">{{ locationsState }}</output>
    <output data-testid="concurrent-state">{{ concurrentState }}</output>
    <output data-testid="concurrent-first">{{ concurrentFirst }}</output>
    <output data-testid="concurrent-second">{{ concurrentSecond }}</output>
    <output data-testid="multiple-locations">{{ multipleLocations }}</output>
  </main>`,
})
class ReferenceDataContractsGallery {
  referenceDataState = 'idle';
  referenceDataError = '';
  regions = '';
  services = '';
  locations = '';
  locationsState = 'idle';
  concurrentState = 'idle';
  concurrentFirst = '';
  concurrentSecond = '';
  multipleLocations = '';

  constructor(private readonly injector: Injector, private readonly changeDetectorRef: ChangeDetectorRef) {}

  loadReferenceData(): void {
    this.referenceDataState = 'loading';
    this.referenceDataError = '';
    const service = this.injector.get(RefDataService);
    forkJoin({ regions: service.regions$, services: service.services$, locations: service.locations$ }).subscribe({
      next: value => {
        this.regions = value.regions.map(region => region.description).join(', ');
        this.services = value.services.map(item => item.service_description).join(', ');
        this.locations = value.locations.map(item => item.site_name).join(', ');
        this.referenceDataState = 'ready';
        this.changeDetectorRef.markForCheck();
      },
      error: () => {
        this.referenceDataError = 'Reference data request failed';
        this.referenceDataState = 'error';
        this.changeDetectorRef.markForCheck();
      },
    });
  }

  loadLocations(): void {
    this.locationsState = 'loading';
    this.injector.get(RefDataService).getLocationsByServiceCodes(['IA']).subscribe({
      next: value => {
        this.locations = value.map(item => item.site_name).join(', ');
        this.locationsState = 'ready';
        this.changeDetectorRef.markForCheck();
      },
      error: () => {
        this.locationsState = 'error';
        this.changeDetectorRef.markForCheck();
      },
    });
  }

  loadLocationsConcurrently(): void {
    this.concurrentState = 'loading';
    const service = this.injector.get(RefDataService);
    forkJoin([service.getLocationsByServiceCodes(['IA']), service.getLocationsByServiceCodes(['IA'])]).subscribe({
      next: ([first, second]) => {
        this.concurrentFirst = first.map(item => item.site_name).join(', ');
        this.concurrentSecond = second.map(item => item.site_name).join(', ');
        this.concurrentState = 'ready';
        this.changeDetectorRef.markForCheck();
      },
      error: () => {
        this.concurrentState = 'error';
        this.changeDetectorRef.markForCheck();
      },
    });
  }

  loadMultipleLocations(): void {
    this.locationsState = 'loading';
    this.injector.get(RefDataService).getLocationsByServiceCodes(['IA', 'UNKNOWN']).subscribe({
      next: value => {
        this.multipleLocations = value.map(item => item.site_name).join(', ');
        this.locationsState = 'ready';
        this.changeDetectorRef.markForCheck();
      },
      error: () => {
        this.locationsState = 'error';
        this.changeDetectorRef.markForCheck();
      },
    });
  }
}

export function startReferenceDataContractsGallery() {
  return bootstrapApplication(ReferenceDataContractsGallery, { providers: [provideHttpClient()] });
}
