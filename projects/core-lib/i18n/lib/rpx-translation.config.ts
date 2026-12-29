export type ValidityDurationSpec = {
    years?: number;
    quarters?: number;
    months?: number;
    weeks?: number;
    days?: number;
    hours?: number;
    minutes?: number;
    seconds?: number;
    milliseconds?: number;
};

export class RpxTranslationConfig {
  validity!: ValidityDurationSpec;
  baseUrl!: string;

  debounceTimeMs = 300;
  testMode = false;
  /** Cache source fallbacks after HTTP failures by default; set false to allow retries after an outage. */
  cacheFailureFallback?: boolean;
}
