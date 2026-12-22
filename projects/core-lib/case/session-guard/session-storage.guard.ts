import { Inject, Injectable, Optional, InjectionToken } from '@angular/core';
import { CanActivate, Router } from '@angular/router';
import { StructuredLoggerService } from '@hmcts/rpx-xui-core-lib/case/logging';
import { SessionStorageService, scrubStoredCredentials } from '@hmcts/rpx-xui-core-lib/browser/session-storage';

export type SessionJsonErrorLogger = (error: unknown) => void;

export const SessionErrorRoute = new InjectionToken<string>('SessionErrorRoute');
export const SessionJsonErrorLogger = new InjectionToken<SessionJsonErrorLogger>('SessionJsonErrorLogger');

@Injectable({
  providedIn: 'root',
})
export class SessionStorageGuard implements CanActivate {
  private readonly logger = new StructuredLoggerService();

  constructor(
    private readonly sessionStorageService: SessionStorageService,
    private readonly router: Router,
    @Optional() @Inject(SessionErrorRoute) private readonly errorRoute?: string,
    @Optional() @Inject(SessionJsonErrorLogger) private readonly errorLogger?: SessionJsonErrorLogger
  ) {}

  public canActivate(): boolean {
    const userInfoStr = this.sessionStorageService.getItem('userDetails');
    if (!userInfoStr) {
      return true;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(userInfoStr);
    } catch (error) {
      this.logger.error('safeJsonParse failed to parse JSON.', {
        errorName: error instanceof Error ? error.name : 'UnknownError'
      });
      parsed = null;
    }
    if (parsed !== null) {
      if (typeof parsed === 'object' && !Array.isArray(parsed)) {
        scrubStoredCredentials(this.sessionStorageService, 'userDetails', parsed);
      }
      return true;
    }

    const error = new Error('Invalid userDetails in session storage');
    if (this.errorLogger) {
      this.errorLogger(error);
    } else {
      this.logger.error('Invalid userDetails in session storage.', { error });
    }
    this.router.navigate([this.errorRoute || '/session-error']);
    return false;
  }
}
