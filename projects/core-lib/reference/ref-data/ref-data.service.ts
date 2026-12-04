import { Injectable } from '@angular/core';
import { forkJoin, Observable, of } from 'rxjs';
import { catchError, map, shareReplay, take } from 'rxjs/operators';
import { LocationByEPIMMSModel } from '@hmcts/rpx-xui-core-lib/reference/locations';
import { RefDataHMCTSService } from './ref-data-htmcs-service.model';
import { RefDataRegion } from './ref-data-region.model';
import { RefDataDataAccessService } from './ref-data-data-access.service';

@Injectable({
  providedIn: 'root'
})
export class RefDataService {
  public regions$: Observable<RefDataRegion[]>;
  public services$: Observable<RefDataHMCTSService[]>;
  public locations$: Observable<LocationByEPIMMSModel[]>;
  private readonly locationsByServiceCodesCache: {[serviceCode: string]: Observable<LocationByEPIMMSModel[]>} = {};

  constructor(private readonly refDataDataAccessService: RefDataDataAccessService) {
    this.regions$ = this.refDataDataAccessService.getRegions().pipe(shareReplay());
    this.services$ = this.refDataDataAccessService.getServices().pipe(shareReplay());
    this.locations$ = this.refDataDataAccessService.getLocations().pipe(shareReplay());
  }

  public getLocationsByServiceCodes(serviceCodes: string[]): Observable<LocationByEPIMMSModel[]> {
    const observables: Observable<LocationByEPIMMSModel[]>[] = [];
    if (serviceCodes.length === 0) return of([]);
    serviceCodes.forEach(serviceCode => {
      if (!this.locationsByServiceCodesCache[serviceCode]) {
        this.locationsByServiceCodesCache[serviceCode] = this.refDataDataAccessService.getLocationsByServiceCode(serviceCode).pipe(
          catchError(() => {
            delete this.locationsByServiceCodesCache[serviceCode];
            return of({ court_venues: [] });
          }),
          map(responseData => responseData.court_venues),
          shareReplay()
        );
      }

      observables.push(this.locationsByServiceCodesCache[serviceCode]);
    });

    return forkJoin(observables).pipe(
      map((values) => values.reduce((acc, val) => acc.concat(val), [])),
      take(1)
    );
  }
}
