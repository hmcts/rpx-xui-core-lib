import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import {
  AbstractAppConfig,
  CurrentUserService,
  HttpError,
  HttpErrorService,
  HttpService,
  OptionsType,
} from '@hmcts/rpx-xui-core-lib/case/notifier';
import { Activity } from '../../domain/activity/activity.model';
import { StructuredLoggerService } from '@hmcts/rpx-xui-core-lib/case/logging';
import { SessionStorageService } from '@hmcts/rpx-xui-core-lib/browser/session-storage';

// @dynamic
@Injectable()
export class ActivityService {
  public static get ACTIVITY_VIEW() { return 'view'; }
  public static get ACTIVITY_EDIT() { return 'edit'; }

  private readonly logger = new StructuredLoggerService();

  constructor(
    private readonly http: HttpService,
    private readonly appConfig: AbstractAppConfig,
    private readonly sessionStorageService: SessionStorageService
  ) {}

  public get isEnabled(): boolean {
    const generation = CurrentUserService.getTransientGeneration(this.sessionStorageService);
    return Boolean(this.activityUrl() && generation !== null && generation === this.authorizedGeneration && this.userAuthorised);
  }
  public static readonly DUMMY_CASE_REFERENCE = '0';

  private userAuthorised: boolean = undefined;
  private authorizedGeneration: number | null = null;
  private verifyingGeneration: number | null = null;
  private verificationSequence = 0;

  private static handleHttpError(response: HttpErrorResponse): HttpError {
    const error: HttpError = HttpErrorService.convertToHttpError(response);
    if (response?.status !== error.status) {
      error.status = response.status;
    }
    return error;
  }

  public getOptions(): OptionsType {
    const token = CurrentUserService.getTransientToken(this.sessionStorageService);
    let headers = new HttpHeaders().set('Content-Type', 'application/json');
    if (token) {
      headers = headers.set('Authorization', token);
    }
    return {
      headers,
      withCredentials: true,
      observe: 'body',
    };
  }

  public getActivities(...caseId: string[]): Observable<Activity[]> {
    try {
      const options = this.getOptions();
      const url = `${this.activityUrl()}/cases/${caseId.join(',')}/activity`;
      return this.http
        .get(url, options, false, ActivityService.handleHttpError)
        .pipe(
          map(response => response)
        );
    } catch (error) {
      this.logUserMayNotBeAuthenticated(error);
    }
  }

  public postActivity(caseId: string, activity: string): Observable<Activity[]> {
    try {
      const options = this.getOptions();
      const url = `${this.activityUrl()}/cases/${caseId}/activity`;
      const body = { activity };
      return this.http
        .post(url, body, options, false)
        .pipe(
          map(response => response)
        );
    } catch (error) {
      this.logUserMayNotBeAuthenticated(error);
    }
  }

  public verifyUserIsAuthorized(): void {
    const generation = CurrentUserService.getTransientGeneration(this.sessionStorageService);
    if (generation === null || !this.activityUrl()) {
      this.verificationSequence++;
      this.verifyingGeneration = null;
      this.authorizedGeneration = null;
      this.userAuthorised = undefined;
      return;
    }
    if (this.authorizedGeneration === generation && this.userAuthorised !== undefined) return;
    if (this.verifyingGeneration === generation) return;

    this.userAuthorised = undefined;
    this.authorizedGeneration = null;
    this.verifyingGeneration = generation;
    const sequence = ++this.verificationSequence;
    const request = this.getActivities(ActivityService.DUMMY_CASE_REFERENCE);
    if (!request) {
      this.verifyingGeneration = null;
      return;
    }
    request.subscribe(
      () => this.finishVerification(generation, sequence, true),
      error => this.finishVerification(generation, sequence, ![401, 403].includes(error.status)),
      () => {
        if (sequence === this.verificationSequence && this.verifyingGeneration === generation) {
          this.verifyingGeneration = null;
        }
      }
    );
  }

  private finishVerification(generation: number, sequence: number, authorized: boolean): void {
    if (sequence !== this.verificationSequence) return;
    this.verifyingGeneration = null;
    if (generation !== CurrentUserService.getTransientGeneration(this.sessionStorageService)) return;
    this.authorizedGeneration = generation;
    this.userAuthorised = authorized;
  }

  private activityUrl(): string {
    return this.appConfig.getActivityUrl();
  }

  private logUserMayNotBeAuthenticated(error: unknown): void {
    this.logger.error('User may not be authenticated. Activity request was not sent.', { error });
  }
}
