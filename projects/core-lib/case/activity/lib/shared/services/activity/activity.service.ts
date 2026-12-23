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
  USER_DETAILS
} from '@hmcts/rpx-xui-core-lib/case/notifier';
import { Activity } from '../../domain/activity/activity.model';
import { StructuredLoggerService } from '@hmcts/rpx-xui-core-lib/case/logging';
import { SessionStorageService } from '@hmcts/rpx-xui-core-lib/browser/session-storage';

interface AuthorizationContext {
  userId: string | null;
  hasTransientToken: boolean;
  sessionRevision: number;
  activityUrl: string;
  hasStoredProfile: boolean;
}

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
    const context = this.currentAuthorizationContext();
    return context.hasStoredProfile && Boolean(context.activityUrl) && this.userAuthorised === true;
  }
  public static readonly DUMMY_CASE_REFERENCE = '0';

  private userAuthorised: boolean = undefined;
  private authorizationContext?: AuthorizationContext;
  private authorizationGeneration = 0;
  private authorizationPending = false;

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
    const context = this.currentAuthorizationContext();
    if (!context.hasStoredProfile || !context.activityUrl || this.userAuthorised !== undefined || this.authorizationPending) return;

    const generation = this.authorizationGeneration;
    this.authorizationPending = true;
    const request = this.getActivities(ActivityService.DUMMY_CASE_REFERENCE);
    if (!request) {
      this.authorizationPending = false;
      return;
    }
    let received = false;
    request.subscribe(
      () => {
        received = true;
        this.finishAuthorization(generation, true);
      },
      error => this.finishAuthorization(generation, [401, 403].indexOf(error.status) <= -1),
      () => {
        if (!received && generation === this.authorizationGeneration) this.authorizationPending = false;
      }
    );
  }

  private currentAuthorizationContext(): AuthorizationContext {
    const context: AuthorizationContext = {
      userId: CurrentUserService.readUserId(this.sessionStorageService),
      hasTransientToken: Boolean(CurrentUserService.getTransientToken(this.sessionStorageService)),
      sessionRevision: CurrentUserService.getSessionRevision(this.sessionStorageService),
      activityUrl: this.activityUrl(),
      hasStoredProfile: Boolean(this.sessionStorageService.getItem(USER_DETAILS))
    };
    const previous = this.authorizationContext;
    if (!previous || previous.userId !== context.userId || previous.hasTransientToken !== context.hasTransientToken ||
      previous.sessionRevision !== context.sessionRevision || previous.activityUrl !== context.activityUrl ||
      previous.hasStoredProfile !== context.hasStoredProfile) {
      this.authorizationContext = context;
      this.authorizationGeneration += 1;
      this.authorizationPending = false;
      this.userAuthorised = undefined;
    }
    return context;
  }

  private finishAuthorization(generation: number, authorised: boolean): void {
    this.currentAuthorizationContext();
    if (generation !== this.authorizationGeneration) return;
    this.authorizationPending = false;
    this.userAuthorised = authorised;
  }

  private activityUrl(): string {
    return this.appConfig.getActivityUrl();
  }

  private logUserMayNotBeAuthenticated(error: unknown): void {
    this.logger.error('User may not be authenticated. Activity request was not sent.', { error });
  }
}
