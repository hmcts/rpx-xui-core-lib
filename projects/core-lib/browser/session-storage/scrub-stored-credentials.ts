const sensitiveFields = ['token', 'iss', 'ssoProvider', 'sub', 'subname'] as const;

/** Rewrite an already parsed session record only when it contains legacy credentials. */
export function scrubStoredCredentials(
  storage: Pick<Storage, 'setItem'>,
  key: string,
  record: object
): void {
  if (!sensitiveFields.some(field => field in record)) return;
  const safeRecord: Record<string, unknown> = { ...record };
  for (const field of sensitiveFields) delete safeRecord[field];
  storage.setItem(key, JSON.stringify(safeRecord));
}
