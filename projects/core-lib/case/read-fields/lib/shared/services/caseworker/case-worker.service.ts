import { Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { AbstractAppConfig, HttpErrorService, HttpService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { Caseworker } from '../../domain/work-allocation/case-worker.model';
import { StaffCacheRoleCategory, StaffUser } from '../../domain/work-allocation/staff-user.model';

@Injectable()
export class CaseworkerService {

  constructor(
    private readonly http: HttpService,
    private readonly appConfig: AbstractAppConfig,
    private readonly errorService: HttpErrorService
  ) {
  }

  public getUserByIdamId(idamId: string): Observable<Caseworker> {
    const url = `${this.appConfig.getWorkAllocationApiUrl()}/caseworker/getUserByIdamId`;
    const body = { idamId };
    return this.http
      .post(url, body)
      .pipe(
        catchError(error => {
          this.errorService.setError(error);
          return throwError(error);
        })
      );
  }

  public searchStaffUsers(
    services: string[],
    searchTerm: string,
    roleCategories: StaffCacheRoleCategory[]
  ): Observable<StaffUser[]> {
    const url = `${this.appConfig.getWorkAllocationApiUrl()}/caseworker/getUsersByServiceName`;
    const normalisedSearchTerm = searchTerm.toLowerCase();

    return this.http
      .post(url, { services, term: searchTerm })
      .pipe(
        map((caseworkers: Caseworker[]) => caseworkers
          .filter(caseworker => roleCategories.some(roleCategory => caseworker.roleCategories.includes(roleCategory)))
          .map(caseworker => ({
            idamId: caseworker.idamId,
            displayName: `${caseworker.firstName} ${caseworker.lastName}`.trim(),
            ...(caseworker.email ? { emailId: caseworker.email } : {})
          }))
          .filter(staffUser => staffUser.displayName.toLowerCase().includes(normalisedSearchTerm))
        ),
        catchError(error => {
          this.errorService.setError(error);
          return throwError(error);
        })
      );
  }
}
