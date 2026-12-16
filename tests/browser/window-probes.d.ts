import type { CookieService } from '@hmcts/rpx-xui-core-lib/ui/cookie';
import type { SessionStorageService } from '@hmcts/rpx-xui-core-lib/browser/session-storage';
import type { WorkbasketApplyEvent } from '@hmcts/rpx-xui-core-lib/case/workbasket-filters';

declare global {
  interface Window {
    whenTranslationStable?: () => Promise<void>;
    genericFilterFixture: () => { form: Record<string, unknown>; submitted: boolean };
    workbasketFiltersFixture: () => { applied: WorkbasketApplyEvent | null; resets: number };
    lookupHarness: {
      counts(): number[];
      taskServices(): string[];
      workTypeTerms(): string[];
      taskOptions(): unknown[];
      answerTask(index: number, label: string): void;
      answerTaskRecord(index: number): void;
      emptyTask(index: number): void;
      malformedTask(index: number): void;
      failTask(index: number): void;
      answerWork(index: number, label: string, key?: string): void;
      answerWorkChoices(index: number): void;
      emptyWork(index: number): void;
      failWork(index: number): void;
    };
    locationHarness: {
      requests(): Array<{ serviceIds: string; locationType: string; searchTerm: string }>;
      cachedRequests(): string[];
    };
    reuseProbe: { requestCount(): number };
    personHarness: { count(): number; answer(index: number, people: import('@hmcts/rpx-xui-core-lib/ui/find-person').Person[]): void };
    cookieProbe: CookieService;
    sessionStorageProbe: SessionStorageService;
    windowProbe: unknown;
  }
}
